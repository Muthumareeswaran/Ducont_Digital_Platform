<?php
require_once __DIR__ . '/config.php';
$db = getDB();

$result = $db->query("SELECT id, username, plain_password FROM users WHERE plain_password != '' AND plain_password IS NOT NULL");
$updated = 0;
while ($row = $result->fetch_assoc()) {
    $hash = password_hash($row['plain_password'], PASSWORD_DEFAULT);
    $id   = (int)$row['id'];
    $db->query("UPDATE users SET password_hash = '$hash' WHERE id = $id");
    echo "Updated: {$row['username']}<br>";
    $updated++;
}
echo "<br><strong>Done. $updated user(s) updated.</strong>";
