-- Permissions the app needs, spelled out table by table.
-- Older Supabase projects gave these to every new table and function by
-- themselves. New projects don't, so without this file the app would get
-- "permission denied". Row-level security still decides which rows people see.
-- Run once in the Supabase SQL Editor, after 032.

begin;

grant select, insert, update, delete on public.app_admins to service_role;
grant select, insert, update, delete on public.assets to authenticated;
grant select, insert, update, delete on public.assets to service_role;
grant select, insert, update, delete on public.feedback to authenticated;
grant select, insert, update, delete on public.feedback to service_role;
grant select, insert, update, delete on public.household_invites to authenticated;
grant select, insert, update, delete on public.household_invites to service_role;
grant select, insert, update, delete on public.household_members to authenticated;
grant select, insert, update, delete on public.household_members to service_role;
grant insert, update, delete on public.households to authenticated;
grant select, insert, update, delete on public.households to service_role;
grant select, insert, update, delete on public.maintenance_records to authenticated;
grant select, insert, update, delete on public.maintenance_records to service_role;
grant select, insert, update, delete on public.profiles to anon;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;
grant select, insert, update, delete on public.receipt_folders to service_role;
grant select, insert, update, delete on public.record_line_items to authenticated;
grant select, insert, update, delete on public.record_line_items to service_role;
grant select, insert, update, delete on public.reminders to authenticated;
grant select, insert, update, delete on public.reminders to service_role;
grant select, insert, update, delete on public.scan_checks to authenticated;
grant select, insert, update, delete on public.scan_checks to service_role;
grant select, insert, update, delete on public.usage_log to authenticated;
grant select, insert, update, delete on public.usage_log to service_role;

grant execute on function public.admin_list_feedback() to service_role;
grant execute on function public.admin_list_households() to service_role;
grant execute on function public.admin_list_signups() to service_role;
grant execute on function public.admin_scan_accuracy() to service_role;
grant execute on function public.admin_set_feedback_done(uuid,boolean) to service_role;
grant execute on function public.admin_set_plan(uuid,text,date,text) to service_role;
grant execute on function public.check_asset_privacy() to anon, authenticated, service_role;
grant execute on function public.check_record_mileage() to anon, authenticated, service_role;
grant execute on function public.create_invite() to service_role;
grant execute on function public.delete_my_account() to service_role;
grant execute on function public.ensure_household() to service_role;
grant execute on function public.free_scan_limit() to anon, authenticated, service_role;
grant execute on function public.household_is_pro(households) to service_role;
grant execute on function public.i_am_admin() to service_role;
grant execute on function public.is_app_admin() to service_role;
grant execute on function public.join_household(text) to service_role;
grant execute on function public.leave_household() to service_role;
grant execute on function public.list_members() to service_role;
grant execute on function public.make_admin(uuid) to service_role;
grant execute on function public.my_household_id() to service_role;
grant execute on function public.my_plan() to service_role;
grant execute on function public.my_receipt_folders() to service_role;
grant execute on function public.raise_vehicle_mileage() to anon, authenticated, service_role;
grant execute on function public.receipt_access(text) to service_role;
grant execute on function public.reminder_km_only_on_vehicles() to anon, authenticated, service_role;
grant execute on function public.remove_member(uuid) to service_role;
grant execute on function public.rename_household(text) to service_role;
grant execute on function public.reset_invites() to service_role;
grant execute on function public.scans_this_month(uuid) to service_role;
grant execute on function public.set_my_name(text) to service_role;
grant execute on function public.take_private_things(uuid,uuid) to service_role;
grant execute on function public.today_in_canada() to anon, authenticated, service_role;

commit;

notify pgrst, 'reload schema';
