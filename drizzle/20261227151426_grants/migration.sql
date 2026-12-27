revoke all on all tables in schema public from anon, authenticated;
--> statement-breakpoint
grant select, insert, update, delete on maps, nodes, node_contents, node_messages to authenticated;
--> statement-breakpoint
grant select on usage_windows to authenticated;
