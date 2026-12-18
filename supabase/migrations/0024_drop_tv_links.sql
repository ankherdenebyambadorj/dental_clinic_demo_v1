-- Round 2, change 11: the waiting room TV is removed. tv_links held only screen links (a token
-- hash, a label and the branch): no medical or money data, and no table refers to it. Old audit
-- rows about TV links stay in audit_log.
drop table if exists public.tv_links;
