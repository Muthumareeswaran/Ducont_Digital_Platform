<?php
$db = getDB();

function lookupDistinct($db, $sql) {
    $r = $db->query($sql);
    $items = [];
    while ($row = $r->fetch_row()) {
        if ($row[0] !== null && $row[0] !== '') $items[] = $row[0];
    }
    sort($items);
    return array_values(array_unique($items));
}

if ($method === 'GET') {
    $regions = lookupDistinct($db,
        "SELECT DISTINCT region FROM companies WHERE region IS NOT NULL AND region != '' ORDER BY region"
    );

    $currencies = lookupDistinct($db,
        "SELECT DISTINCT transaction_currency AS c FROM companies WHERE transaction_currency IS NOT NULL AND transaction_currency != ''
         UNION SELECT DISTINCT reporting_currency FROM companies WHERE reporting_currency IS NOT NULL AND reporting_currency != ''
         UNION SELECT DISTINCT currency FROM invoices WHERE currency IS NOT NULL AND currency != ''"
    );

    $countries = lookupDistinct($db,
        "SELECT DISTINCT country FROM companies WHERE country IS NOT NULL AND country != ''
         UNION SELECT DISTINCT country FROM customers WHERE country IS NOT NULL AND country != ''"
    );

    $lobs = lookupDistinct($db,
        "SELECT DISTINCT lob FROM companies WHERE lob IS NOT NULL AND lob != ''
         UNION SELECT DISTINCT lob FROM invoices WHERE lob IS NOT NULL AND lob != ''
         UNION SELECT DISTINCT lob FROM projects WHERE lob IS NOT NULL AND lob != ''"
    );

    $departments = lookupDistinct($db,
        "SELECT DISTINCT department FROM employees WHERE department IS NOT NULL AND department != '' ORDER BY department"
    );

    $designations = lookupDistinct($db,
        "SELECT DISTINCT designation FROM employees WHERE designation IS NOT NULL AND designation != '' ORDER BY designation"
    );

    $roles = lookupDistinct($db,
        "SELECT DISTINCT role FROM users WHERE role IS NOT NULL AND role != '' AND active = 1
         UNION
         SELECT DISTINCT role FROM role_menu_access WHERE role IS NOT NULL AND role != ''
         ORDER BY role"
    );

    $industries = lookupDistinct($db,
        "SELECT DISTINCT industry FROM customers WHERE industry IS NOT NULL AND industry != '' ORDER BY industry"
    );

    // Role -> Designations map: union of users table and role_menu_access so all
    // configured designations appear even if no user is assigned yet
    $rd_result = $db->query(
        "SELECT DISTINCT role, designation FROM users
         WHERE role IS NOT NULL AND role != '' AND designation IS NOT NULL AND designation != '' AND active = 1
         UNION
         SELECT DISTINCT role, designation FROM role_menu_access
         WHERE role IS NOT NULL AND role != '' AND designation IS NOT NULL AND designation != ''
         ORDER BY role, designation"
    );
    $role_designations = [];
    while ($row = $rd_result->fetch_assoc()) {
        $role_designations[$row['role']][] = $row['designation'];
    }

    success([
        'regions'           => $regions,
        'currencies'        => $currencies,
        'countries'         => $countries,
        'lobs'              => $lobs,
        'departments'       => $departments,
        'designations'      => $designations,
        'roles'             => $roles,
        'industries'        => $industries,
        'role_designations' => $role_designations,
    ]);
}

error("Method not allowed", 405);
