-- Zátěžová data: 1 000 000 aktivních uživatelů v ČR a SK s profily, zájmy a relacemi.
-- Spuštění: psql "$DATABASE_URL" -f apps/api/scripts/zatez-seed.sql   (jen do prázdné testovací DB!)
\timing on
INSERT INTO interests(id, slug) SELECT gen_random_uuid(), 'zajem-'||g FROM generate_series(1,60) g;
INSERT INTO users(id, email, email_verified, status, birth_date, country_code)
SELECT gen_random_uuid(), 'user'||g||'@example.cz', true, 'active', date '1970-01-01' + (random()*12000)::int, CASE WHEN random()<0.7 THEN 'CZ' ELSE 'SK' END
FROM generate_series(1,1000000) g;
INSERT INTO profiles(user_id, nickname, city, location_cell, languages)
SELECT id, 'kamos', 'mesto',
  ST_SetSRID(ST_MakePoint(round((12.1 + random()*10.4)::numeric,2), round((47.8 + random()*3.2)::numeric,2)),4326), '{cs}'
FROM users;
INSERT INTO profile_interests(user_id, interest_id)
SELECT DISTINCT p.user_id, i.id FROM profiles p
CROSS JOIN LATERAL (SELECT id FROM interests ORDER BY random() + 0 * length(p.user_id::text) LIMIT 5) i;
INSERT INTO sessions(id, user_id, token, expires_at) SELECT gen_random_uuid(), id, md5(id::text), now() + interval '30 days' FROM users;
ANALYZE;
SELECT pg_size_pretty(pg_database_size('kamos')) AS db_size;
