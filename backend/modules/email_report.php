<?php
// email_report.php — Send P&L report PDF via Gmail SMTP (STARTTLS, no extra libraries)

// ─── Minimal SMTP client ──────────────────────────────────────────────────────
class SmtpMailer
{
    /** @var resource|null */
    private $sock = null;

    // Read one complete SMTP response (handles multi-line like 250-...)
    private function read(): string
    {
        $buf = '';
        while ($line = fgets($this->sock, 515)) {
            $buf .= $line;
            // Last line of a response has a space at position 3: "250 OK"
            // Continuation lines have a dash: "250-SIZE 35882577"
            if (strlen($line) < 4 || $line[3] === ' ') break;
        }
        return $buf;
    }

    // Send a command and return the server response
    private function cmd(string $c): string
    {
        fwrite($this->sock, $c . "\r\n");
        return $this->read();
    }

    // Send a command and throw if the response doesn't start with $code
    private function expect(string $code, string $c): void
    {
        $r = $this->cmd($c);
        if (strpos($r, $code) !== 0) {
            throw new RuntimeException("SMTP command [{$c}] failed. Server replied: " . trim($r));
        }
    }

    /**
     * Connect to Gmail via STARTTLS, authenticate, and send one message
     * to all $recipients (single SMTP session, all addresses in To: header).
     */
    public function sendMail(
        array  $recipients,
        string $subject,
        string $htmlBody,
        string $pdfBase64,
        string $pdfFilename
    ): void {
        $host = SMTP_HOST;
        $port = SMTP_PORT;
        $user = SMTP_USER;
        $pass = SMTP_PASS;

        // ── 1. Open TCP connection ───────────────────────────────
        $ctx = stream_context_create([
            'ssl' => ['verify_peer' => false, 'verify_peer_name' => false],
        ]);
        $this->sock = @stream_socket_client(
            "tcp://{$host}:{$port}",
            $errno, $errstr, 30,
            STREAM_CLIENT_CONNECT, $ctx
        );
        if (!$this->sock) {
            throw new RuntimeException("Cannot connect to smtp.gmail.com:{$port} — {$errstr} ({$errno})");
        }
        stream_set_timeout($this->sock, 30);

        // ── 2. SMTP handshake ────────────────────────────────────
        $this->read();                              // 220 smtp.gmail.com ESMTP banner
        $this->expect('250', 'EHLO localhost');     // EHLO to list capabilities
        $this->expect('220', 'STARTTLS');           // Request TLS upgrade

        // ── 3. Upgrade to TLS ────────────────────────────────────
        $ok = stream_socket_enable_crypto(
            $this->sock, true,
            STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT
        );
        if (!$ok) {
            throw new RuntimeException("TLS handshake failed. Ensure PHP openssl extension is enabled.");
        }

        // ── 4. Re-introduce after TLS ────────────────────────────
        $this->expect('250', 'EHLO localhost');

        // ── 5. AUTH LOGIN ────────────────────────────────────────
        $this->expect('334', 'AUTH LOGIN');
        $this->expect('334', base64_encode($user));
        $this->expect('235', base64_encode($pass));

        // ── 6. Envelope ──────────────────────────────────────────
        $this->expect('250', "MAIL FROM:<{$user}>");
        foreach ($recipients as $addr) {
            $r = $this->cmd("RCPT TO:<{$addr}>");
            if (strpos($r, '250') !== 0 && strpos($r, '251') !== 0) {
                throw new RuntimeException("RCPT TO <{$addr}> rejected: " . trim($r));
            }
        }

        // ── 7. DATA ──────────────────────────────────────────────
        $r = $this->cmd('DATA');
        if (strpos($r, '354') !== 0) {
            throw new RuntimeException("DATA command rejected: " . trim($r));
        }

        $mime = $this->buildMime($user, $recipients, $subject, $htmlBody, $pdfBase64, $pdfFilename);
        // End DATA with CRLF.CRLF
        fwrite($this->sock, $mime . "\r\n.\r\n");

        $r = $this->read();
        if (strpos($r, '250') !== 0) {
            throw new RuntimeException("Message rejected by Gmail: " . trim($r));
        }

        // ── 8. Disconnect ────────────────────────────────────────
        $this->cmd('QUIT');
        fclose($this->sock);
        $this->sock = null;
    }

    // Build the full MIME message string (multipart/mixed with HTML + PDF)
    private function buildMime(
        string $from,
        array  $to,
        string $subject,
        string $html,
        string $pdfBase64,
        string $filename
    ): string {
        $b = '----=_MimePart_' . bin2hex(random_bytes(8));

        $msg  = "From: " . SMTP_FROM_NAME . " <{$from}>\r\n";
        $msg .= "To: " . implode(', ', $to) . "\r\n";
        $msg .= "Subject: " . mb_encode_mimeheader($subject, 'UTF-8', 'B') . "\r\n";
        $msg .= "MIME-Version: 1.0\r\n";
        $msg .= "Content-Type: multipart/mixed; boundary=\"{$b}\"\r\n\r\n";

        // HTML body part
        $msg .= "--{$b}\r\n";
        $msg .= "Content-Type: text/html; charset=UTF-8\r\n";
        $msg .= "Content-Transfer-Encoding: base64\r\n\r\n";
        $msg .= chunk_split(base64_encode($html)) . "\r\n";

        // PDF attachment
        $msg .= "--{$b}\r\n";
        $msg .= "Content-Type: application/pdf; name=\"{$filename}\"\r\n";
        $msg .= "Content-Transfer-Encoding: base64\r\n";
        $msg .= "Content-Disposition: attachment; filename=\"{$filename}\"\r\n\r\n";
        $msg .= chunk_split($pdfBase64) . "\r\n";

        $msg .= "--{$b}--";

        // SMTP dot-stuffing: any line starting with '.' must be doubled
        $lines = explode("\r\n", $msg);
        $lines = array_map(
            fn($l) => (strlen($l) > 0 && $l[0] === '.') ? '.' . $l : $l,
            $lines
        );
        return implode("\r\n", $lines);
    }
}

// ─── Request handler ──────────────────────────────────────────────────────────

if ($method !== 'POST') error("Method not allowed", 405);

if (!defined('SMTP_PASS') || SMTP_PASS === '') {
    error(
        "Gmail App Password not configured. " .
        "Open backend/config.php and set SMTP_PASS to your 16-character Gmail App Password. " .
        "Generate one at: https://myaccount.google.com/apppasswords",
        503
    );
}

$b = getBody();

$recipients = array_values(array_filter(
    array_map('trim', $b['recipients'] ?? []),
    fn($e) => filter_var($e, FILTER_VALIDATE_EMAIL)
));
$subject    = trim($b['subject']    ?? 'P&L Report');
$pdf_b64    = $b['pdf_base64']      ?? '';
$filename   = preg_replace('/[^a-zA-Z0-9_.\-]/', '_', $b['filename'] ?? 'PnL_Report.pdf');
$body_html  = $b['body_html']       ?? '<p>Please find the attached P&amp;L Report.</p>';

if (empty($recipients)) error("No valid recipient email addresses provided", 400);
if (empty($pdf_b64))    error("No PDF data provided", 400);

try {
    (new SmtpMailer())->sendMail($recipients, $subject, $body_html, $pdf_b64, $filename);
    success(['sent' => count($recipients), 'failed' => []]);
} catch (RuntimeException $e) {
    error("Email delivery failed: " . $e->getMessage(), 502);
}
