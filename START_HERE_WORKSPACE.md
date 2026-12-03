# Install your new executive workspace

1. Back up your repository and database.
2. Upload the **contents** of `replacement-files/` into the root of your existing repository. Preserve all folder paths and replace matching files. Do not upload the ZIP itself or create an extra enclosing folder. Keep unchanged repository files.
3. Keep your real Vercel Supabase settings. Keep `WORKSPACE_DESIGN_PREVIEW` **false or unset** in Production. `.env.example` is only a template.
4. Ensure the earlier profiles recursion repair was applied. Then review/run `supabase/workspace_read_access.sql` in that same Supabase project to allow founder/admin enquiry reads. Neither script disables RLS or resets passwords.
5. Commit, deploy on Vercel, and test both founders. Ordinary login now sends owner/admin accounts into the founder workspace rather than the student area.

The main workspace opens at `/admin/founder` after login. It no longer displays the public website navigation, social strip, marketing footer, or floating chat buttons.

The supplied live review environment uses **illustrative sample data**. Production reads the existing permitted records from your configured Supabase project. Finance document viewing is available; journal posting, financial reports, refunds, provider integrations, and other planned workflows are explicitly gated.

Read `docs/workspace/RELEASE_GUIDE.md` for exact installation, security limitations, and rollback. The complete original master prompt is a phased product plan—not all delivered in this workspace release.
