-- Allow deleting Auth users from the Supabase dashboard.
-- Without CASCADE, public.users blocks auth.users deletes.
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_id_fkey;
ALTER TABLE public.users
  ADD CONSTRAINT users_id_fkey
  FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
