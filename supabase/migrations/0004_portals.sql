-- Portails automatiques : un type de page 'portal' dont le contenu est
-- généré à partir des tags (voir lib/portal.ts).
--
-- À exécuter une fois dans le SQL Editor du projet Supabase, APRÈS le
-- déploiement du commit qui remplace `select('*')` dans la page partagée
-- (app/share/[token]/page.tsx), et AVANT celui qui ajoute `portal_config`
-- à PAGE_META_COLUMNS. Rejouable sans risque.

-- 1. Valeurs permises pour `type` (aujourd'hui seulement 'page' et 'journal').
alter table public.pages drop constraint if exists pages_type_check;
alter table public.pages
  add constraint pages_type_check check (type in ('page', 'journal', 'portal'));

-- 2. Configuration du portail (sections, tri, liste « À écrire »).
--    Nulle pour les pages ordinaires ; toujours un objet JSON sinon.
alter table public.pages
  add column if not exists portal_config jsonb;
alter table public.pages drop constraint if exists pages_portal_config_object;
alter table public.pages
  add constraint pages_portal_config_object
  check (portal_config is null or jsonb_typeof(portal_config) = 'object');

-- 3. Index sur les tags : les portails filtrent par tags (&&, @>), et la
--    gestion des tags (étape 7) les réécrit en masse.
create index if not exists pages_tags_gin_idx on public.pages using gin (tags);

-- 4. Confidentialité de portal_config.
--    Les lignes restent protégées par les politiques existantes :
--    « users manage their own pages » (propriétaire : lecture + écriture)
--    et « public can read shared pages » (lecture d'une page partagée).
--    Cette dernière exposerait toutes les colonnes, portal_config compris,
--    au rôle anon. On retire donc à anon le droit de lire cette colonne :
--    il ne garde la lecture que sur une liste explicite de colonnes.
--    (Une colonne ajoutée plus tard ne sera pas lisible par anon tant
--    qu'elle n'est pas ajoutée ici : c'est voulu.)
revoke select on public.pages from anon;
grant select (
  id, user_id, parent_id, title, content, position, icon, type, tags,
  summary, cover_url, favorite, favorite_position, deleted_at,
  share_token, is_shared, comments_enabled, full_width,
  created_at, updated_at
) on public.pages to anon;
