-- Run this AFTER registering via /register (manual method)
UPDATE profiles SET role = 'owner' WHERE email = 'pardonshumba2021@gmail.com';
UPDATE profiles SET role = 'owner' WHERE email = 'tatendamakuvaza3@gmail.com';
-- Verify:
SELECT email, full_name, role FROM profiles WHERE email IN ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com');
