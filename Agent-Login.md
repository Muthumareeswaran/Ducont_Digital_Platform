This document defines the authentication system and role-based access control (RBAC) for the Enterprise Application.

The system supports:

Country-based login
Company-based login
Multi-role authentication
Screen-level access control
No changes to existing backend schema or business logic
1. Authentication Flow
1.1 Login Inputs

The login screen must include:

Country Selector (Dropdown)
Company Selector (Filtered based on Country)
Employee ID / Email
Password
1.2 Login Process Flow
User Login →
Validate Credentials →
Fetch Employee Record →
Fetch Role + Designation →
Fetch Allowed Screens (Menu Master) →
Generate Session →
Redirect Based on Role
1.3 Authentication Logic
Step 1: Validate User
Verify:
Country
Company
Credentials
Step 2: Fetch Employee Details

From Employee Master:

Employee ID
Role (Admin / Finance / HR / Management)
Designation (Manager / Executive)
Step 3: Fetch Access Control

From Menu Master:

Screens assigned to role + designation
Step 4: Create Session Payload
{
  "employeeId": "EMP001",
  "role": "Finance",
  "designation": "Manager",
  "country": "India",
  "company": "ABC Pvt Ltd",
  "permissions": {
    "Dashboard": ["C", "R", "U", "D"],
    "TransactionMaster": ["C", "R", "U", "D"]
  }
}
2. Role Structure
2.1 Admin Module
Roles:
Designation	Access Type
Admin Manager	Full (CRUD)
Admin Executive	Partial (CR)
Screens:
Dashboard
Customer Master
Company Master
Project Master
Menu Master
Employee Master
2.2 Finance Module
Roles:
Designation	Access Type
Finance Manager	Full (CRUD)
Finance Executive	Partial (CR)
Screens:
Dashboard
Transaction Master
Sales Contract
Expense Entry
Invoice & Billing
P&L
2.3 HR Module
Roles:
Designation	Access Type
HR Manager	Full (CRUD)
HR Executive	Partial (CR)
Screens:
Dashboard
Employee Master
2.4 Management Module
Role:
Management (Read-only with insights)
Screens:
Dashboard (Aggregated data from all modules)
3. Multi-Role Authentication
3.1 Concept

A single employee can have:

Multiple Roles
Multiple Designations
Multiple Company Access
3.2 Role Selection After Login

If multiple roles exist:

Select Role:
[ ] Admin Manager
[ ] Finance Manager
[ ] HR Executive

User selects one role → Session created based on that role.

3.3 Session Switching (Optional)
Allow role switching without logout
Allow company switching (if permitted)
4. Access Control (RBAC)
4.1 Permission Types
Code	Meaning
C	Create
R	Read
U	Update
D	Delete
4.2 Screen-Level Control

Each screen validates access:

if (!permissions.includes("R")) {
  redirect("/unauthorized");
}
4.3 UI Control Rules
Action	Required Permission
View Page	R
Add	C
Edit	U
Delete	D
4.4 Route Protection (React Example)
<Route
  path="/dashboard"
  element={
    permissions.includes("R")
      ? <Dashboard />
      : <Unauthorized />
  }
/>
5. Menu Master Integration
Purpose

Defines:

Screen availability
Role-based access
Designation-based permissions
Runtime Behavior
Login success
Fetch Menu Master configuration
Build dynamic sidebar menu
Example Menu Config
[
  {
    "role": "Finance",
    "designation": "Manager",
    "screen": "Dashboard",
    "permissions": ["C","R","U","D"]
  }
]
6. Country & Company Isolation
Rules
Data must be isolated by company
Each company belongs to a country
Users cannot access:
Other countries
Other companies (unless assigned)
Backend Validation
if (user.company !== request.company) {
  throw "Unauthorized Access";
}
7. Security Guidelines
Use JWT authentication
Token should include:
Role
Permissions
Company
Country
Recommended expiry: 1 hour
8. Logout Flow
Clear token
Clear session data
Redirect to login page
9. Edge Cases
Scenario	Handling
No role assigned	Show error
No screen access	Redirect to unauthorized
Multi-company user	Show selector
Role updated	Force re-login
10. Key Principles
Do not change backend schema
Do not modify existing functionality
Control access only via:
Menu Master
Employee Master
Ensure scalability for:
Multi-country
Multi-company
Multi-role
Final Outcome

This system ensures:

Secure authentication
Flexible role handling
Dynamic UI rendering
Strict access control
Enterprise scalability