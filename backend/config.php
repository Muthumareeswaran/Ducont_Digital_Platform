<?php
// Buffer all output so PHP warnings/notices never corrupt the JSON response
ob_start();

define('SMTP_HOST', 'smtp.gmail.com');
define('SMTP_PORT', 587);
define('SMTP_USER', 'maduraipk23@gmail.com');
define('SMTP_PASS', 'ujbdnqrfctkcgclk');
define('SMTP_FROM_NAME', 'Ducont Digital Platform');

// Catch fatal errors and return them as JSON instead of HTML
register_shutdown_function(function () {
    $err = error_get_last();
    if ($err && in_array($err['type'], [E_ERROR, E_CORE_ERROR, E_COMPILE_ERROR, E_PARSE])) {
        ob_clean();
        header('Content-Type: application/json; charset=UTF-8');
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'error'   => 'PHP Fatal: ' . $err['message'],
            '_file'   => basename($err['file']),
            '_line'   => $err['line'],
        ]);
    } else {
        ob_end_flush();
    }
});

// Never let PHP print warnings/notices into the response body
ini_set('display_errors', '0');
ini_set('log_errors',     '1');
error_reporting(E_ALL);

// ─── Database Configuration ───────────────────────────────────
define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_NAME', 'ddp');

// ─── CORS Headers (allow React dev server) ────────────────────
$allowed_origins = [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:3000',
    'http://localhost:8080',
    'http://localhost',
];

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
header('Access-Control-Allow-Origin: ' . (in_array($origin, $allowed_origins) ? $origin : 'http://localhost:5173'));
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Credentials: true');
header('Content-Type: application/json; charset=UTF-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    ob_end_clean();
    exit();
}

// ─── Database Connection ──────────────────────────────────────
function getDB(): mysqli {
    $conn = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME);
    if ($conn->connect_error) {
        ob_clean();
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'DB connection failed: ' . $conn->connect_error]);
        exit();
    }
    $conn->set_charset('utf8mb4');
    return $conn;
}

// ─── Response helpers ─────────────────────────────────────────
function success($data, int $code = 200): void {
    ob_clean();
    http_response_code($code);
    echo json_encode(['success' => true, 'data' => $data]);
    exit();
}

function error(string $msg, int $code = 400): void {
    ob_clean();
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $msg]);
    exit();
}

function getBody(): array {
    $raw = file_get_contents('php://input');
    return json_decode($raw, true) ?? [];
}
