# Limbaga’s Hitoan

Food ordering app built with React, Vite, and Supabase. Supabase Auth handles accounts; PostgreSQL, row-level security, database functions, and Storage handle application data. There is no PHP API server.

## Setup

1. Create a Supabase project and open its SQL Editor.
2. Run `frontend/supabase/schema.sql`, then run `frontend/supabase/migration.sql`.
3. In Supabase Authentication settings, enable email confirmations. Customer records from the old system link to an Auth account only after its email is verified.
4. Copy `frontend/.env.example` to `frontend/.env`, then set the project URL and publishable (or anon) key from Project Settings → API. Never use the service-role key in React.
5. From `frontend`, run `npm install` and `npm run dev`, then open <http://localhost:5173>.

## Existing accounts and staff

Customers need to sign up with the same email address as their old account, then verify it. This attaches the new Supabase Auth identity to their existing customer record and preserves order history. Old PHP password hashes are removed by the migration and cannot be used to sign in.

Staff accounts must be recreated in Supabase Auth. Use the email `<username>@staff.limbaga.local` for each Auth user. To bootstrap the first Admin, create and confirm that user in Supabase Authentication, then add its profile in SQL Editor:

```sql
insert into public.users (full_name, username, role, auth_user_id)
select 'Administrator', 'admin', 'Admin', id
from auth.users where email = 'admin@staff.limbaga.local';
```

For existing staff profiles, create and confirm the matching Auth user, then link it:

```sql
update public.users
set auth_user_id = (select id from auth.users where email = 'cashier@staff.limbaga.local')
where username = 'cashier';
```

The email prefix must match the staff username entered on the login page. Role and profile records remain in `public.users`; never assign staff roles from public signup metadata. New staff profiles can be added by an existing Admin in Users, then created and linked in Supabase as above. Reset staff passwords from Supabase Authentication.

## Security notes

The migration enables browser access only through RLS policies. Customers can read their own profile and orders; staff permissions are checked in database policies and functions. Order creation recalculates prices from the menu in SQL. Payment updates are atomic. Public menu images use the `menu` Storage bucket.

The migration drops the old `password_hash` columns after moving account authentication to Supabase Auth. Apply it to the existing database only after confirming you have a database backup. The app does not send database credentials or a service-role key to the browser.
