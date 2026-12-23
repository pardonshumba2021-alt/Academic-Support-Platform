# Student community release

- Student entry: **Student workspace → Discussions** (`/dashboard/messages`).
- Founder entry: **Founder workspace → Community oversight** (`/admin/community`). Founder oversight uses the existing active `owner` role, not `admin` or `finance`.
- General, experiences, and peer feedback threads are visible to active, email-confirmed students and founders. A group’s name and description are discoverable by registered students; only joined members and founders can read or download its content. Any active student can join or leave immediately.
- The author and founders are the only readers of a private feedback thread. Founder replies inherit that visibility. Students can report a post by opening a private feedback thread containing the post reference. There are no direct messages in this release.
- Attachments: one JPG, PNG, WebP, PDF, DOCX, or XLSX per post or reply, up to 3 MB. Files use a private bucket and an authenticated, non-cached download route. Only supported raster images have inline previews; documents are downloaded.
- Founders can hide and restore posts, replies or whole groups. Hiding a thread or group also restricts its replies and attachments. Removing content from view does not delete the underlying record.

## Deploy

1. The production Supabase migration `20261223083546_student_community` is already applied. Only apply `supabase/migrations/20261223083546_student_community.sql` to environments where it has not been run. It creates four community tables, access policies, posting functions, and the private `student-community` bucket. It doesn't modify existing student, order, or finance records. If applying through the SQL editor instead, coordinate migration history before running `supabase db push` later.
2. Apply and push the community patch to the GitHub branch linked to Vercel production. The feature uses the existing Supabase URL and publishable/anon key with the caller's session; no new service-role secret is required.
3. Smoke-test with a founder, two test students and a separate non-founder staff account. Confirm that opening the file URL while signed out reveals nothing, a student loses group file access when leaving, and the second student cannot access the first student's private feedback thread or attachment.

## Local tests

Run `npm run typecheck`, `npm run lint`, and `npm run build` from the repository root. Install the test dependencies under `tests/workspace`, then run `node tests/workspace/student-community.mjs` from the root for a PostgreSQL-engine role/visibility regression test. This test does not exercise the deployed Supabase Storage HTTP service or production accounts.

## Student profiles, stories and reactions

- Migration `20261223090104_student_profiles_social.sql` is applied to production Supabase (`ocknwfcojeltedzgdbxv`). Do not run it again.
- New tables: `community_profiles`, `community_stories`, `community_reactions`, `community_blocks`, `community_suggestion_dismissals`, `community_notifications`.
- Profile photos and story images use the private `student-community` bucket and are served only through `/dashboard/messages/people/[id]/photo` and `/dashboard/messages/stories/[id]/image`, which re-check permissions on every request.
- Stories are visible only to their author, founders and students who follow the author. They expire after 24 hours by query filter, not only in the UI.
- Likes are counted publicly per post; dislikes are private to the student who chose them and never notify anyone.
- Suggestions rank founders first, then students in the same study area, shared groups and recent posters. They never return totals and exclude followed, blocked and dismissed students.
- Blocking hides profiles, posts, stories and photos in both directions and removes follows between the two students.
- Verification: `node tests/workspace/student-profiles.mjs` and `node tests/workspace/student-community.mjs` both pass locally. A live signed-in browser test is still required after deployment.

## Short video sharing (T50)

- Migration `20261223092222_student_video_sharing.sql`: adds MP4 and WebM to the `student-community` bucket, raises the bucket limit to 25 MB, and allows video in story media.
- Posts, stories and status updates accept MP4 or WebM up to 25 MB and 60 seconds. Length is checked in the browser before upload and the server validates file signatures.
- Profile photos remain image-only.
- Files stream with byte ranges so videos can seek. Access follows the same visibility rules as images.
- Discussions UI refresh: layered surfaces, clearer hierarchy, sticky sidebar, focus and motion refinements.
