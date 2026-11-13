-- supabase/storage/diary-photos-policy.sql
-- ============================================================
-- Supabase Storage: diary-photos bucket + RLS policies
--
-- Run this AFTER creating the bucket in the Supabase Dashboard:
--   Storage → New bucket → Name: diary-photos → Private (not public)
--
-- Object path pattern: diary-photos/{firebase_uid}/{entry_date}.jpg
-- e.g.  diary-photos/abc123uid/2024-07-11.jpg
-- ============================================================

-- ──────────────────────────────────────────────────────────────
-- Create the bucket via SQL (alternative to Dashboard UI).
-- If you created it in the Dashboard, this is a no-op.
-- ──────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'diary-photos',
  'diary-photos',
  false,                        -- private bucket — no anonymous access
  5242880,                      -- 5 MB per file limit
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do nothing;   -- safe to re-run


-- ──────────────────────────────────────────────────────────────
-- RLS policies for storage.objects
-- Key: (storage.foldername(name))[1] extracts the first path segment,
--       which is the Firebase UID.  Must match auth.jwt()->>'sub'.
-- ──────────────────────────────────────────────────────────────

-- SELECT — authenticated users can read their own photos only
create policy "diary_photos: owner can read"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'diary-photos'
    and (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
  );

-- INSERT — authenticated users can upload to their own folder only
create policy "diary_photos: owner can upload"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'diary-photos'
    and (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
  );

-- UPDATE — authenticated users can replace their own photos only
create policy "diary_photos: owner can update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'diary-photos'
    and (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
  );

-- DELETE — authenticated users can delete their own photos only
create policy "diary_photos: owner can delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'diary-photos'
    and (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
  );


-- ──────────────────────────────────────────────────────────────
-- Verification:
--   SELECT * FROM storage.buckets WHERE id = 'diary-photos';
--   SELECT policyname FROM pg_policies WHERE tablename = 'objects'
--     AND policyname LIKE 'diary_photos%';
-- ──────────────────────────────────────────────────────────────
