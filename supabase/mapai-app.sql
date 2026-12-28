-- Papel que o app usa para falar com o banco (DATABASE_URL). Rode uma vez por banco, como postgres.
-- Ele não tem permissão própria: só consegue assumir `authenticated`, com o RLS valendo.
-- A senha fica fora daqui: defina depois com \password mapai_app
create role mapai_app login noinherit;
grant authenticated to mapai_app with inherit false, set true;
