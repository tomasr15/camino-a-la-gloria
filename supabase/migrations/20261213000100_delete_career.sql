-- Explicit, owner-scoped deletion. The career lock also serializes game commits.
-- Keep Auth and global narrative quota accounting so this never resets quotas.
create function public.delete_career(p_career_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;
  select id into cid from public.careers
    where id = p_career_id and user_id = auth.uid() for update;
  if cid is null then return false; end if;

  delete from narrative_private.events where career_id = cid;
  delete from game_private.receipts where career_id = cid;
  delete from game_private.sessions where career_id = cid;
  delete from game_private.match_results where career_id = cid;
  delete from public.careers where id = cid;
  return true;
end;
$$;

revoke all on function public.delete_career(uuid) from public, anon, service_role;
grant execute on function public.delete_career(uuid) to authenticated;
comment on function public.delete_career(uuid) is
  'Deletes only the authenticated owner''s selected career and its gameplay data, in one transaction. Auth remains intact.';
