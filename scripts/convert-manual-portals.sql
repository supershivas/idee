-- Convertit les six portails manuels (tag « portail ») en portails automatiques.
-- Exécuté le 2026-12-21. À ne lancer qu'une fois : les ajouts de tags ne sont pas rejouables.
-- 1. L'ancien contenu (listes de liens écrites à la main) est copié dans page_history :
--    il se restaure depuis l'historique de la page.
-- 2. Chaque section reçoit un tag ; il est ajouté aux pages que la section listait.
-- 3. La page passe en type 'portal' ; son texte ne garde que l'introduction.
begin;

-- 1. Sauvegarde
insert into public.page_history (page_id, user_id, title, content)
  select id, user_id, title, content from public.pages where id = '324d9298-d20e-513d-b9bd-b5f09e7e5f03' and type <> 'portal';
insert into public.page_history (page_id, user_id, title, content)
  select id, user_id, title, content from public.pages where id = '9ead6dd6-28a1-55c8-950d-36dba41fd3c5' and type <> 'portal';
insert into public.page_history (page_id, user_id, title, content)
  select id, user_id, title, content from public.pages where id = '5c7bfbfa-16f6-5027-ab58-266c60c2c663' and type <> 'portal';
insert into public.page_history (page_id, user_id, title, content)
  select id, user_id, title, content from public.pages where id = 'b8e9c4cd-5584-51fe-b3ba-01be102390ca' and type <> 'portal';
insert into public.page_history (page_id, user_id, title, content)
  select id, user_id, title, content from public.pages where id = '053ca60b-a4c4-53b5-b9af-eaf5b591dfc3' and type <> 'portal';
insert into public.page_history (page_id, user_id, title, content)
  select id, user_id, title, content from public.pages where id = 'bfc2b2be-37aa-56b7-92d0-967c5d66800f' and type <> 'portal';

-- 2. Tags de section sur les pages listées
update public.pages set tags = coalesce(tags, '{}') || array['décadents']::text[] where id = '0092d26b-a2b0-4518-af07-31b2cde57453'; -- "Là-bas" de Joris-Karl Huysmans
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = '20bca85d-69d7-4f36-b0ea-c1fe4e84b3bd'; -- 12 épisodes de la guerre de Troie
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = '5bfc24c4-f033-4c7f-bd8f-acb402752d0d'; -- Adolph Menzel, peintre & dessinateur 
update public.pages set tags = coalesce(tags, '{}') || array['maîtres anciens']::text[] where id = 'ab71a846-0e64-595a-be7a-86b4ffdc70e2'; -- Albrecht Dürer
update public.pages set tags = coalesce(tags, '{}') || array['macabre']::text[] where id = 'da11af67-36c1-47f6-8ab4-7aeb250b710c'; -- Art macabre
update public.pages set tags = coalesce(tags, '{}') || array['fantastique']::text[] where id = 'a3c51e2f-7b84-4d09-8e6a-2f1c9d4b7e50'; -- Arthur C. Clarke
update public.pages set tags = coalesce(tags, '{}') || array['décadents']::text[] where id = '0df8ec47-9126-44ae-b316-9f20b7cac80a'; -- Arthur Rimbaud
update public.pages set tags = coalesce(tags, '{}') || array['décadents']::text[] where id = '2e3e1bc0-6a7b-465d-a301-555b0fc94871'; -- Astarté et Jean Lorrain
update public.pages set tags = coalesce(tags, '{}') || array['xxe siècle']::text[] where id = '863ef645-658f-4df9-991a-614e719810e4'; -- Bataille de Long Tan
update public.pages set tags = coalesce(tags, '{}') || array['littérature étrangère']::text[] where id = 'dbac28f4-242e-499c-8d96-e2fe15f80979'; -- Borges, Kafka et Cortazar
update public.pages set tags = coalesce(tags, '{}') || array['vivant']::text[] where id = 'cb2035fb-4670-4795-9155-35241849e715'; -- Cachalot
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = '93de438c-e01e-41c1-b20c-0bcaf1f790b5'; -- Calendriers pré-chrétien
update public.pages set tags = coalesce(tags, '{}') || array['littérature du xxe']::text[] where id = 'a12ecf61-1b53-5a99-ac00-a948635a354e'; -- Camus et l'absurde
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = 'fe15aef3-164e-4930-9370-cd370e367da9'; -- Caracalla
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = 'a0d3885c-3848-42e8-bf6f-95971f848652'; -- Charles Méryion
update public.pages set tags = coalesce(tags, '{}') || array['trésors']::text[] where id = '926f8132-eeb1-4006-b687-079a5cffd0fa'; -- Codes secrets célèbres
update public.pages set tags = coalesce(tags, '{}') || array['stratégie']::text[] where id = '442edc33-d60a-4255-9279-ca49d685caec'; -- Coffee badging
update public.pages set tags = coalesce(tags, '{}') || array['époque moderne']::text[] where id = '9f95652b-ce1f-4f84-a4d0-d5cfb7cba33a'; -- Contre-réforme
update public.pages set tags = coalesce(tags, '{}') || array['littérature du xxe']::text[] where id = '64d4b876-5c83-426f-bbb6-79b11442d1d7'; -- Cormac McCarthy
update public.pages set tags = coalesce(tags, '{}') || array['macabre']::text[] where id = '7b447291-c735-411e-bd86-6f99bdb6f765'; -- Danse macabre - Baudelaire
update public.pages set tags = coalesce(tags, '{}') || array['macabre']::text[] where id = '1253c566-e789-4359-b30a-461f69f6d273'; -- Deux corbeaux à tête de crâne 
update public.pages set tags = coalesce(tags, '{}') || array['moyen âge']::text[] where id = 'be0edc54-5baf-453d-a376-0b25fa9c40cb'; -- Dit des trois morts et des trois vifs
update public.pages set tags = coalesce(tags, '{}') || array['vie extraterrestre']::text[] where id = '06b7cd85-217a-4666-a798-571d3def3db5'; -- Echelle de Kardachev
update public.pages set tags = coalesce(tags, '{}') || array['art moderne']::text[] where id = '3ae091ea-2fa9-4f14-b104-776344b62dc5'; -- Egon Schiele
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = '9723fba0-119e-4fdb-8e97-eeb527130276'; -- Empereurs romains 
update public.pages set tags = coalesce(tags, '{}') || array['art contemporain']::text[] where id = 'c7e2d9a4-1b5f-4a38-9d60-4e8b3f2a6c17'; -- Espace liminal
update public.pages set tags = coalesce(tags, '{}') || array['planètes']::text[] where id = '5b0e7c1a-3f6d-4e2a-9c41-8d27e0a6b913'; -- Europe (satellite de Jupiter)
update public.pages set tags = coalesce(tags, '{}') || array['art moderne']::text[] where id = '3b943cba-4fa9-4131-9fa0-121f814d0b3c'; -- Felix Nussbaum
update public.pages set tags = coalesce(tags, '{}') || array['littérature étrangère']::text[] where id = 'f32d250b-069d-4e7d-a316-d64f8c09dd2d'; -- Fernando Pessoa
update public.pages set tags = coalesce(tags, '{}') || array['vivant']::text[] where id = '58cb9c51-2fd8-412b-a1ba-e9511dcaf3f3'; -- Fourmis argentines et table sénégalaise
update public.pages set tags = coalesce(tags, '{}') || array['maîtres anciens']::text[] where id = 'a57409be-e2ed-59bb-acc2-d31a4e5bdd95'; -- Francisco de Goya
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = '6324dcf2-8c3c-468e-b8c9-cad77cfb8e20'; -- Frits Thaulow (1847-1906)
update public.pages set tags = coalesce(tags, '{}') || array['caraïbes']::text[] where id = '341d398c-5f7b-4d47-bfa7-da9e4384a1da'; -- Frères de la côte
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = '2aada0e3-b687-4378-a4cf-3716361ceee6'; -- Félicien Rops
update public.pages set tags = coalesce(tags, '{}') || array['gothique']::text[] where id = '55a7282c-90f2-4640-9caf-c393bad59049'; -- George Gordon Byron
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = 'f98e6180-6bda-43c9-8305-6fc9e623c5d9'; -- Gustave Doré
update public.pages set tags = coalesce(tags, '{}') || array['fantastique']::text[] where id = 'acc54eab-0e26-55c2-9927-cfbedbcdcd9d'; -- H. P. Lovecraft
update public.pages set tags = coalesce(tags, '{}') || array['science-fiction']::text[] where id = 'b8dfd149-af1a-42c6-a415-84c0fbd77093'; -- Hard science
update public.pages set tags = coalesce(tags, '{}') || array['planètes']::text[] where id = 'c7d1fdd8-373e-4630-a579-318dfe74e96f'; -- Hexagone de Saturne
update public.pages set tags = coalesce(tags, '{}') || array['japon']::text[] where id = '8ccda1d7-3323-5c10-a33a-f2d8dff00d26'; -- Hokusai et l'estampe japonaise
update public.pages set tags = coalesce(tags, '{}') || array['science-fiction', 'fantastique']::text[] where id = 'ea74573d-19ed-4ed2-9214-e8d6a3c39e58'; -- Horreur cosmique
update public.pages set tags = coalesce(tags, '{}') || array['fantastique']::text[] where id = '99eea0cf-a6c3-4d86-a28a-ea5845e82229'; -- Iain Banks
update public.pages set tags = coalesce(tags, '{}') || array['décadents']::text[] where id = '1321dbc0-4c68-497a-9b33-737a296f23ce'; -- Jean Lorrain - Contes d’un buveur d’ether
update public.pages set tags = coalesce(tags, '{}') || array['époque moderne']::text[] where id = 'cf3111ed-af71-473a-93c6-b6168d72efa4'; -- Johann de Witt
update public.pages set tags = coalesce(tags, '{}') || array['art contemporain']::text[] where id = '684a958c-5425-48c4-bbea-731d6c47b2e3'; -- John Brosio
update public.pages set tags = coalesce(tags, '{}') || array['gothique']::text[] where id = 'ac2a85b7-5dcb-4e9e-97a2-832363c11ab9'; -- John Keats
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = '64101fa3-f107-4482-85cd-38e22c3c2833'; -- John Martin
update public.pages set tags = coalesce(tags, '{}') || array['littérature étrangère']::text[] where id = 'a877b7c4-14b4-458b-b1e3-729f06aa6ca5'; -- Jorge Luis Borges - Le labyrinthe
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = '627c988f-ca1d-44ec-a229-78d30c622d1d'; -- Jules César, un rendez-vous avec la mort
update public.pages set tags = coalesce(tags, '{}') || array['littérature étrangère']::text[] where id = 'c792cd61-f837-4e67-8000-6a8a23b3cde1'; -- Julio Cortazar
update public.pages set tags = coalesce(tags, '{}') || array['planètes']::text[] where id = 'daa691ee-fd41-42df-8d8b-af9a2674fb81'; -- Jupiter 
update public.pages set tags = coalesce(tags, '{}') || array['maîtres anciens']::text[] where id = '5e133dd3-18ed-53b6-91ad-e32adf1b8e4e'; -- Jérôme Bosch
update public.pages set tags = coalesce(tags, '{}') || array['époque moderne']::text[] where id = 'db6aeb53-8b20-494a-863d-94e162913c3b'; -- Jésuites vs Jansénistes (XVIIe siècle)
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = 'f519d954-e227-5d99-983d-925363dfe541'; -- L'Antiquité romaine
update public.pages set tags = coalesce(tags, '{}') || array['littérature du xxe']::text[] where id = '2a207d44-5935-50e8-a291-d4aa19aefe12'; -- L'existentialisme
update public.pages set tags = coalesce(tags, '{}') || array['vivant']::text[] where id = 'c9e1885a-fe81-5e78-bbc6-c56d062d5261'; -- L'évolution (Darwin)
update public.pages set tags = coalesce(tags, '{}') || array['révolutions']::text[] where id = 'ab57c2ba-ce3a-4b0d-8921-2d56b71783c9'; -- La Citadelle Laferrière
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = '34896833-9999-4e33-8318-29a87b492cd6'; -- La buveuse d'absinthe
update public.pages set tags = coalesce(tags, '{}') || array['littérature du xxe']::text[] where id = '2ffcbac9-db12-46c2-8f1e-e12a658ded96'; -- La chute - Camus
update public.pages set tags = coalesce(tags, '{}') || array['xxe siècle']::text[] where id = '7d54fdd5-1415-4ba9-b6c4-6dc5d0a5d781'; -- La guerre des tranchées (1914-1918)
update public.pages set tags = coalesce(tags, '{}') || array['moyen âge']::text[] where id = 'c4b8a579-5982-5c31-8946-0a46daf85d03'; -- La peste noire (1347-1352)
update public.pages set tags = coalesce(tags, '{}') || array['révolutions']::text[] where id = '598df07e-e0dd-576a-9e7c-de06eae8b05f'; -- La révolution haïtienne (1791-1804)
update public.pages set tags = coalesce(tags, '{}') || array['maîtres anciens']::text[] where id = '79602d2b-2ac5-4525-a3f4-68ee667b6305'; -- Le Bernin
update public.pages set tags = coalesce(tags, '{}') || array['cosmologie']::text[] where id = '2936df77-4e5e-5461-925d-8e531b44de97'; -- Le Big Bang et les trous noirs
update public.pages set tags = coalesce(tags, '{}') || array['littérature du xxe', 'trésors']::text[] where id = 'd2d7e469-c7e3-467d-9027-c6526572a371'; -- Le Chercheur d'or - Le Clézio
update public.pages set tags = coalesce(tags, '{}') || array['gothique']::text[] where id = '36fecb3e-127b-4a20-923f-3d8adcfa593a'; -- Le Château d’Otrante 
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = '62e3b185-5d5f-4107-8386-bdcf8b69ad10'; -- Le Cycle troyen perdu
update public.pages set tags = coalesce(tags, '{}') || array['littérature du xxe']::text[] where id = '0b6ff7fa-83f2-477e-9e15-1d011efb4b39'; -- Le Grand Meaulnes - Alain-Fournier
update public.pages set tags = coalesce(tags, '{}') || array['cosmologie']::text[] where id = '8da603dc-1674-53c4-ab84-626b11308cfd'; -- Le Système solaire
update public.pages set tags = coalesce(tags, '{}') || array['pirates', 'océan indien']::text[] where id = 'd56143bf-ab2c-4f32-ae59-f332204fca70'; -- Le cryptogramme de La Buse
update public.pages set tags = coalesce(tags, '{}') || array['stratégie']::text[] where id = 'e4246323-2db7-4a60-b3e1-92c5b1ccfffe'; -- Le dilemme du prisonnier
update public.pages set tags = coalesce(tags, '{}') || array['littérature du xxe']::text[] where id = 'dcc4b01a-5c69-490f-b71d-45d843fbbd4f'; -- Le feu follet 
update public.pages set tags = coalesce(tags, '{}') || array['gothique']::text[] where id = '7704eafc-89a2-570b-880d-5af0e7744924'; -- Le romantisme noir et le gothique
update public.pages set tags = coalesce(tags, '{}') || array['vie extraterrestre']::text[] where id = 'e4b8a2c6-5d17-4f93-a0e1-7c3d9b6f2a58'; -- Le signal Wow! (1977)
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = '64ac4f3f-f934-5395-a308-e843aaee0058'; -- Le symbolisme belge
update public.pages set tags = coalesce(tags, '{}') || array['époque moderne', 'caraïbes']::text[] where id = 'e79e6181-8276-4562-999d-17a84208f5ac'; -- Le traité de Ryswick (1697)
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = '36e24142-d5f3-48ab-9812-2ed21fb1799c'; -- Les Chants cypriens 
update public.pages set tags = coalesce(tags, '{}') || array['antiquité']::text[] where id = 'e17e387b-f9bc-4cb3-b7fe-74029e65deda'; -- Les Horaces et les Curiaces
update public.pages set tags = coalesce(tags, '{}') || array['gothique']::text[] where id = '982b559e-b46e-44f2-bc0e-547f0f2b589d'; -- Les Nuits - Poème d'Edward Young
update public.pages set tags = coalesce(tags, '{}') || array['décadents']::text[] where id = 'c54ae23f-e354-4472-aaa7-634f64013a1c'; -- Les ailes folles - Dubus
update public.pages set tags = coalesce(tags, '{}') || array['vie extraterrestre']::text[] where id = '079a91da-1bbe-58a1-ba08-613d40b2d54e'; -- Les exoplanètes
update public.pages set tags = coalesce(tags, '{}') || array['physique']::text[] where id = 'd813ad2b-a862-5d87-a2d2-b4d3ed2fba00'; -- Les fractales et Mandelbrot
update public.pages set tags = coalesce(tags, '{}') || array['révolutions']::text[] where id = 'bdd760c7-0503-45df-bce8-3ec42b9367be'; -- Les gars de la Révolution française
update public.pages set tags = coalesce(tags, '{}') || array['stratégie']::text[] where id = '4d28867a-4199-5c94-bc2c-ddac51d62aa8'; -- Les lois empiriques (Murphy, Goodhart, Pareto…)
update public.pages set tags = coalesce(tags, '{}') || array['xxe siècle']::text[] where id = '00489f7c-9174-4dad-8022-6d2baf7c4392'; -- Les traités de Rome (1957)
update public.pages set tags = coalesce(tags, '{}') || array['planètes']::text[] where id = '7b6ef94a-7b68-48bf-9088-8cfed6d94bac'; -- Lāhainā Noon
update public.pages set tags = coalesce(tags, '{}') || array['gothique']::text[] where id = '7a20bf29-371e-4785-9b17-026ebbed7759'; -- Mary Shelley
update public.pages set tags = coalesce(tags, '{}') || array['révolutions']::text[] where id = '4161de12-e6cc-4c3e-a520-aa766246bb57'; -- Massacre de la rue Transnonain
update public.pages set tags = coalesce(tags, '{}') || array['décadents']::text[] where id = '7caa4f97-19be-44a6-b6a3-38de803f9d40'; -- Maurice Rollinat (1846-1903)
update public.pages set tags = coalesce(tags, '{}') || array['art contemporain']::text[] where id = '3a2347a9-bba6-4f62-97ba-d4fafd97779c'; -- Maurizio Cattelan
update public.pages set tags = coalesce(tags, '{}') || array['littérature du xxe']::text[] where id = 'c9e2eb8c-dc73-499b-959a-bebf69306fdf'; -- Mishima - le pavillon d’or
update public.pages set tags = coalesce(tags, '{}') || array['stratégie']::text[] where id = 'a7e4ca11-a521-47fd-942a-ce94d37292a8'; -- Move 37
update public.pages set tags = coalesce(tags, '{}') || array['art moderne']::text[] where id = '243ea28f-e089-4882-98bd-500879ee666b'; -- Nicolas Roerich
update public.pages set tags = coalesce(tags, '{}') || array['mathématiques']::text[] where id = '3a0ea62c-8c68-467c-9c18-b090341db663'; -- Nombre de Shannon
update public.pages set tags = coalesce(tags, '{}') || array['art moderne']::text[] where id = 'b7ecf190-732b-45cf-a8c2-a45b1d5df4dd'; -- Nuda veritas - Gustav Klimt 
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = 'e3414ede-8683-4793-8171-1e58d417368d'; -- Odilon Redon
update public.pages set tags = coalesce(tags, '{}') || array['vivant']::text[] where id = '14ef8f42-b8d2-4575-aac0-14324ab176ea'; -- Organoïde
update public.pages set tags = coalesce(tags, '{}') || array['vie extraterrestre']::text[] where id = '1965a7e4-f56e-441b-8611-94d4d1216469'; -- Paradoxe de Fermi et Grand Filtre
update public.pages set tags = coalesce(tags, '{}') || array['vivant']::text[] where id = '148d4cf4-e341-4cdc-ab45-a124e12cf7f8'; -- Parasitoïde
update public.pages set tags = coalesce(tags, '{}') || array['décadents']::text[] where id = '0adbd290-ea1a-412d-8bbe-b5e816f87330'; -- Paul Verlaine
update public.pages set tags = coalesce(tags, '{}') || array['gothique']::text[] where id = '795345c9-6c9e-4a1d-aaf2-6eb0eee2ebe0'; -- Percy Bysshe Shelley
update public.pages set tags = coalesce(tags, '{}') || array['maîtres anciens']::text[] where id = '86a9583c-6962-5727-99d2-ea806101cf8f'; -- Pieter Bruegel l'Ancien
update public.pages set tags = coalesce(tags, '{}') || array['maîtres anciens']::text[] where id = '2cd7fdf8-f6ca-5b80-91f1-e1d62dfdb5d9'; -- Piranèse
update public.pages set tags = coalesce(tags, '{}') || array['stratégie']::text[] where id = '24315070-df36-4785-9246-066b3fd06ec8'; -- Piège de Thucydide
update public.pages set tags = coalesce(tags, '{}') || array['stratégie']::text[] where id = '6566279a-c85f-4c8d-a13b-084428a83d2f'; -- Point de Schelling
update public.pages set tags = coalesce(tags, '{}') || array['art contemporain']::text[] where id = 'fb91ac19-587a-4998-a083-f323a9f372b7'; -- Reuben Wu
update public.pages set tags = coalesce(tags, '{}') || array['symbolisme']::text[] where id = 'de1e60c6-0008-47bf-a860-0d2ed6a0e93c'; -- Rodolphe Bresdin
update public.pages set tags = coalesce(tags, '{}') || array['fantastique']::text[] where id = '485f4dcb-2c4c-4e2b-afd3-958cea891813'; -- Salvation de Peter F. Hamilton
update public.pages set tags = coalesce(tags, '{}') || array['art contemporain']::text[] where id = '329ff97f-275f-4478-a3fe-be0e46da560d'; -- Seapunk
update public.pages set tags = coalesce(tags, '{}') || array['étoiles']::text[] where id = '28fe2535-5119-44a1-a531-62960548d6fe'; -- Sol B (Némésis)
update public.pages set tags = coalesce(tags, '{}') || array['macabre']::text[] where id = 'b5b02a91-b148-417c-84ce-6e7c2acd1ce7'; -- Tentation de saint Antoine 
update public.pages set tags = coalesce(tags, '{}') || array['planètes']::text[] where id = 'c762a518-aa41-410f-9d95-747580d4d953'; -- Terraformation de Mars
update public.pages set tags = coalesce(tags, '{}') || array['gothique']::text[] where id = 'efada7cc-fff2-41e4-8af5-9d7a3b71a31f'; -- Thomas Chatterton (1752–1770)
update public.pages set tags = coalesce(tags, '{}') || array['époque moderne']::text[] where id = '7bb09148-2fc8-4d99-8cd4-89470b1f26bc'; -- Théodore de Neuhoff
update public.pages set tags = coalesce(tags, '{}') || array['planètes']::text[] where id = '236f75b2-f946-58cd-b1f7-0a4bcd5be6ac'; -- Titan et Encelade
update public.pages set tags = coalesce(tags, '{}') || array['révolutions']::text[] where id = '7304a67b-cbee-461f-8f99-4d9e0c83681d'; -- Toussaint Louverture
update public.pages set tags = coalesce(tags, '{}') || array['missions spatiales']::text[] where id = '23d7d782-a01d-5c76-b6b0-eab5689e0330'; -- Voyager et le disque d’or
update public.pages set tags = coalesce(tags, '{}') || array['étoiles', 'trésors']::text[] where id = '4f2e9e8e-f2c0-41fc-b9af-9434b90e8e74'; -- Écu de Sobieski

-- 3. Conversion
update public.pages set type = 'portal',
  content = '<blockquote><p>Planètes, lunes, étoiles, missions et la grande question de la vie ailleurs.</p></blockquote>',
  portal_config = '{"version": 1, "main_tag": "astrophysique", "intro_from_content": true, "sections": [{"id": "s-cosmologie", "title": "☀️ Vue d’ensemble", "tags_any": ["cosmologie"]}, {"id": "s-planetes", "title": "🪐 Planètes et lunes", "tags_any": ["planètes"]}, {"id": "s-etoiles", "title": "✨ Étoiles et constellations", "tags_any": ["étoiles"]}, {"id": "s-missions-spatiales", "title": "🛰️ Missions", "tags_any": ["missions spatiales"]}, {"id": "s-vie-extraterrestre", "title": "👽 La vie ailleurs", "tags_any": ["vie extraterrestre"]}, {"id": "s-science-fiction", "title": "📚 Dans la fiction", "tags_any": ["science-fiction"]}], "sort": "title", "show_summary": true, "show_todo": true, "todo": ["La Lune et le programme Apollo", "Mars, la planète", "Les comètes", "La Voie lactée"]}'::jsonb
where id = '324d9298-d20e-513d-b9bd-b5f09e7e5f03' and type <> 'portal'; -- Portail Espace
update public.pages set type = 'portal',
  content = '<blockquote><p>Les grandes théories de la physique et du vivant, les maths, les jeux de stratégie et les idées qui font réfléchir.</p></blockquote>',
  portal_config = '{"version": 1, "main_tag": "science", "intro_from_content": true, "sections": [{"id": "s-physique", "title": "⚛️ Physique", "tags_any": ["physique"]}, {"id": "s-vivant", "title": "🧬 Vivant", "tags_any": ["vivant"]}, {"id": "s-mathematiques", "title": "🔢 Mathématiques", "tags_any": ["mathématiques"]}, {"id": "s-strategie", "title": "♟️ Décisions et stratégie", "tags_any": ["stratégie"]}, {"id": "s-experiencedepensee", "title": "💭 Expériences de pensée", "tags_any": ["expériencedepensée"]}, {"id": "s-philosophie", "title": "🏺 Philosophie", "tags_any": ["philosophie"]}], "sort": "title", "show_summary": true, "show_todo": true, "todo": ["Les Lumières et la méthode scientifique", "Les biais cognitifs", "L''intelligence artificielle"]}'::jsonb
where id = '9ead6dd6-28a1-55c8-950d-36dba41fd3c5' and type <> 'portal'; -- Portail Idées et sciences
update public.pages set type = 'portal',
  content = '<blockquote><p>De l''Antiquité au XXe siècle, en passant par les épidémies, les révolutions et les traités.</p></blockquote>',
  portal_config = '{"version": 1, "main_tag": "histoire", "intro_from_content": true, "sections": [{"id": "s-antiquite", "title": "🏺 Antiquité", "tags_any": ["antiquité"]}, {"id": "s-moyen-age", "title": "⚔️ Moyen Âge", "tags_any": ["moyen âge"]}, {"id": "s-epoque-moderne", "title": "⛪ XVIe-XVIIIe siècles", "tags_any": ["époque moderne"]}, {"id": "s-revolutions", "title": "✊ Révolutions", "tags_any": ["révolutions"]}, {"id": "s-xxe-siecle", "title": "🪖 XXe siècle", "tags_any": ["xxe siècle"]}, {"id": "s-pirates", "title": "🏴‍☠️ Pirates", "tags_any": ["pirates"]}], "sort": "title", "show_summary": true, "show_todo": true, "todo": ["Les Lumières", "La Belgique et le Congo", "La Grèce antique", "La Seconde Guerre mondiale"]}'::jsonb
where id = '5c7bfbfa-16f6-5027-ab58-266c60c2c663' and type <> 'portal'; -- Portail Histoire
update public.pages set type = 'portal',
  content = '<blockquote><p>Peintres, graveurs, illustrateurs, graphistes et le grand fil de l''art macabre.</p></blockquote>',
  portal_config = '{"version": 1, "main_tag": "art", "intro_from_content": true, "sections": [{"id": "s-macabre", "title": "💀 L''art macabre", "tags_any": ["macabre"]}, {"id": "s-maitres-anciens", "title": "🖼️ Maîtres anciens", "tags_any": ["maîtres anciens"]}, {"id": "s-symbolisme", "title": "🌙 XIXe siècle et symbolisme", "tags_any": ["symbolisme"]}, {"id": "s-art-moderne", "title": "🖌️ XXe siècle", "tags_any": ["art moderne"]}, {"id": "s-japon", "title": "🌊 Japon", "tags_any": ["japon"]}, {"id": "s-art-contemporain", "title": "📸 Contemporain", "tags_any": ["art contemporain"]}, {"id": "s-graphisme", "title": "✒️ Graphisme", "tags_any": ["graphisme"]}], "sort": "title", "show_summary": true, "show_todo": true, "todo": ["La ligne claire (Hergé, Jacobs)", "Moebius", "Franquin", "Hiroshige", "Escher"]}'::jsonb
where id = 'b8e9c4cd-5584-51fe-b3ba-01be102390ca' and type <> 'portal'; -- Portail Art et illustration
update public.pages set type = 'portal',
  content = '<blockquote><p>Romans, poésie, mouvements littéraires et écrivains.</p></blockquote>',
  portal_config = '{"version": 1, "main_tag": "littérature", "intro_from_content": true, "sections": [{"id": "s-gothique", "title": "🦇 Romantisme noir et gothique", "tags_any": ["gothique"]}, {"id": "s-decadents", "title": "🥀 Décadents et symbolistes", "tags_any": ["décadents"]}, {"id": "s-fantastique", "title": "🐙 Fantastique et science-fiction", "tags_any": ["fantastique"]}, {"id": "s-litterature-du-xxe", "title": "🪨 XXe siècle", "tags_any": ["littérature du xxe"]}, {"id": "s-litterature-etrangere", "title": "🌎 Ailleurs", "tags_any": ["littérature étrangère"]}, {"id": "s-cinema", "title": "🎬 Cinéma", "tags_any": ["cinéma"]}], "sort": "title", "show_summary": true, "show_todo": true, "todo": ["Edgar Allan Poe", "Baudelaire et Les Fleurs du mal", "Kafka", "Dostoïevski"]}'::jsonb
where id = '053ca60b-a4c4-53b5-b9af-eaf5b591dfc3' and type <> 'portal'; -- Portail Littérature
update public.pages set type = 'portal',
  content = '<blockquote><p>Flibustiers des Caraïbes, pirates de l''océan Indien, trésors cachés et cryptogrammes.</p></blockquote>',
  portal_config = '{"version": 1, "main_tag": "pirates", "intro_from_content": true, "sections": [{"id": "s-caraibes", "title": "⚓ Les Caraïbes", "tags_any": ["caraïbes"]}, {"id": "s-ocean-indien", "title": "🌊 L''océan Indien", "tags_any": ["océan indien"]}, {"id": "s-tresors", "title": "🔐 Trésors et codes", "tags_any": ["trésors"]}, {"id": "s-haiti", "title": "🇭🇹 Saint-Domingue et Haïti", "tags_any": ["haïti"]}], "sort": "title", "show_summary": true, "show_todo": true, "todo": ["L''île de la Tortue", "Henry Morgan et le sac de Panama", "Les femmes pirates : Anne Bonny et Mary Read", "Libertalia"]}'::jsonb
where id = 'bfc2b2be-37aa-56b7-92d0-967c5d66800f' and type <> 'portal'; -- Portail Pirates et mers lointaines

commit;
