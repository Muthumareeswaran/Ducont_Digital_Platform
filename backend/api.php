<?php
require_once __DIR__ . '/config.php';

$module = $_GET['module'] ?? '';
$action = $_GET['action'] ?? 'list';
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;
$method = $_SERVER['REQUEST_METHOD'];

switch ($module) {
    case 'auth':          require __DIR__ . '/modules/auth.php';       break;
    case 'companies':       require __DIR__ . '/modules/companies.php';   break;
    case 'customers':       require __DIR__ . '/modules/customers.php';   break;
    case 'employees':       require __DIR__ . '/modules/employees.php';   break;
    case 'rev_codes':       require __DIR__ . '/modules/rev_codes.php';   break;
    case 'contracts':       require __DIR__ . '/modules/contracts.php';   break;
    case 'invoices':        require __DIR__ . '/modules/invoices.php';    break;
    case 'projects':        require __DIR__ . '/modules/projects.php';    break;
    case 'allocations':     require __DIR__ . '/modules/allocations.php'; break;
    case 'financial':       require __DIR__ . '/modules/financial.php';   break;
    case 'users':           require __DIR__ . '/modules/users.php';       break;
    case 'dashboard':       require __DIR__ . '/modules/dashboard.php';   break;
    case 'upload':          require __DIR__ . '/modules/upload.php';      break;
    case 'menus':           require __DIR__ . '/modules/menus.php';        break;
    case 'expenses':        require __DIR__ . '/modules/expenses.php';     break;
    case 'lookup':          require __DIR__ . '/modules/lookup.php';       break;
    case 'management_dashboard': require __DIR__ . '/modules/management_dashboard.php'; break;
    case 'management_pl':        require __DIR__ . '/modules/management_pl.php';        break;
    case 'hr_dashboard':         require __DIR__ . '/modules/hr_dashboard.php';         break;
    case 'finance_executive':    require __DIR__ . '/modules/finance_executive.php';    break;
    case 'email_report':         require __DIR__ . '/modules/email_report.php';         break;
    default:
        error("Unknown module: '$module'", 404);
}
