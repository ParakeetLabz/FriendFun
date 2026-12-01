-- Version poll (u169): one vote per account on which version should be
-- the website version ('og' or 'current'). Run this in the Supabase SQL
-- Editor. Until then, votes are kept in the server's memory only and are
-- lost when the server restarts.
alter table users add column if not exists version_poll text;
