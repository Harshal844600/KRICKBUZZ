-- =============================================================================
-- KRIKBUZZ LIVE — 004_seed_demo.sql
-- Idempotent seed data for teams, squads, live 'demo' match, and discovery matches.
-- =============================================================================

INSERT INTO public.teams (id, name, short_name, primary_color, secondary_color)
VALUES
  ('team-mm', 'Mumbai Mavericks', 'MM', '#FDE047', '#0A0A0A'),
  ('team-bb', 'Bengaluru Blaze', 'BB', '#EF4444', '#171717'),
  ('team-cc', 'Chennai Chargers', 'CC', '#FACC15', '#1C1917'),
  ('team-kk', 'Kolkata Kings', 'KK', '#A855F7', '#0F172A'),
  ('team-dd', 'Delhi Dynamos', 'DD', '#60A5FA', '#0A0A0A'),
  ('team-hh', 'Hyderabad Hawks', 'HH', '#F97316', '#171717')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  primary_color = EXCLUDED.primary_color,
  secondary_color = EXCLUDED.secondary_color;

INSERT INTO public.players (id, team_id, name, role, batting_order, is_bowler)
VALUES
  -- Mumbai Mavericks (MM)
  ('mm-01', 'team-mm', 'Aarav Sharma', 'batter', 1, false),
  ('mm-02', 'team-mm', 'Rohan Mehta', 'keeper', 2, false),
  ('mm-03', 'team-mm', 'Vikram Iyer', 'batter', 3, false),
  ('mm-04', 'team-mm', 'Kabir Verma', 'batter', 4, false),
  ('mm-05', 'team-mm', 'Devansh Nair', 'allrounder', 5, true),
  ('mm-06', 'team-mm', 'Arjun Kulkarni', 'allrounder', 6, true),
  ('mm-07', 'team-mm', 'Siddharth Rao', 'bowler', 7, true),
  ('mm-08', 'team-mm', 'Karan Malhotra', 'bowler', 8, true),
  ('mm-09', 'team-mm', 'Nikhil Joshi', 'bowler', 9, true),
  ('mm-10', 'team-mm', 'Pranav Desai', 'bowler', 10, true),
  ('mm-11', 'team-mm', 'Reyansh Gupta', 'bowler', 11, true),

  -- Bengaluru Blaze (BB)
  ('bb-01', 'team-bb', 'Vihaan Reddy', 'batter', 1, false),
  ('bb-02', 'team-bb', 'Aditya Menon', 'batter', 2, false),
  ('bb-03', 'team-bb', 'Shaurya Patel', 'keeper', 3, false),
  ('bb-04', 'team-bb', 'Raghav Bhat', 'batter', 4, false),
  ('bb-05', 'team-bb', 'Dhruv Kapoor', 'allrounder', 5, true),
  ('bb-06', 'team-bb', 'Ishaan Hegde', 'allrounder', 6, true),
  ('bb-07', 'team-bb', 'Tanmay Shetty', 'bowler', 7, true),
  ('bb-08', 'team-bb', 'Yashwant Gowda', 'bowler', 8, true),
  ('bb-09', 'team-bb', 'Harshil Shah', 'bowler', 9, true),
  ('bb-10', 'team-bb', 'Varun Pillai', 'bowler', 10, true),
  ('bb-11', 'team-bb', 'Zaid Khan', 'bowler', 11, true),

  -- Chennai Chargers (CC)
  ('cc-01', 'team-cc', 'Karthik Subramanian', 'batter', 1, false),
  ('cc-02', 'team-cc', 'Mahesh Krishnan', 'keeper', 2, false),
  ('cc-03', 'team-cc', 'Rishi Natarajan', 'batter', 3, false),
  ('cc-04', 'team-cc', 'Deepak Sundar', 'allrounder', 4, true),
  ('cc-05', 'team-cc', 'Surya Balan', 'allrounder', 5, true),
  ('cc-06', 'team-cc', 'Vivek Anand', 'batter', 6, false),
  ('cc-07', 'team-cc', 'Tarun Venkat', 'bowler', 7, true),
  ('cc-08', 'team-cc', 'Gautam Raj', 'bowler', 8, true),
  ('cc-09', 'team-cc', 'Ashwin Kumar', 'bowler', 9, true),
  ('cc-10', 'team-cc', 'Naveen Chari', 'bowler', 10, true),
  ('cc-11', 'team-cc', 'Sanjay Prasad', 'bowler', 11, true),

  -- Kolkata Kings (KK)
  ('kk-01', 'team-kk', 'Ritik Banerjee', 'batter', 1, false),
  ('kk-02', 'team-kk', 'Ayan Ghosh', 'keeper', 2, false),
  ('kk-03', 'team-kk', 'Sourav Chatterjee', 'batter', 3, false),
  ('kk-04', 'team-kk', 'Manav Sen', 'allrounder', 4, true),
  ('kk-05', 'team-kk', 'Parth Das', 'batter', 5, false),
  ('kk-06', 'team-kk', 'Niloy Roy', 'allrounder', 6, true),
  ('kk-07', 'team-kk', 'Anirban Bose', 'bowler', 7, true),
  ('kk-08', 'team-kk', 'Subham Dey', 'bowler', 8, true),
  ('kk-09', 'team-kk', 'Kunal Mitra', 'bowler', 9, true),
  ('kk-10', 'team-kk', 'Chirag Saha', 'bowler', 10, true),
  ('kk-11', 'team-kk', 'Arnab Paul', 'bowler', 11, true),

  -- Delhi Dynamos (DD)
  ('dd-01', 'team-dd', 'Yash Chopra', 'batter', 1, false),
  ('dd-02', 'team-dd', 'Nitin Khanna', 'keeper', 2, false),
  ('dd-03', 'team-dd', 'Mohit Arora', 'batter', 3, false),
  ('dd-04', 'team-dd', 'Samarth Bedi', 'allrounder', 4, true),
  ('dd-05', 'team-dd', 'Abhay Saini', 'batter', 5, false),
  ('dd-06', 'team-dd', 'Rahul Sehgal', 'allrounder', 6, true),
  ('dd-07', 'team-dd', 'Varun Malik', 'bowler', 7, true),
  ('dd-08', 'team-dd', 'Sumit Yadav', 'bowler', 8, true),
  ('dd-09', 'team-dd', 'Aman Gill', 'bowler', 9, true),
  ('dd-10', 'team-dd', 'Mayank Negi', 'bowler', 10, true),
  ('dd-11', 'team-dd', 'Lokesh Rana', 'bowler', 11, true),

  -- Hyderabad Hawks (HH)
  ('hh-01', 'team-hh', 'Tejas Varma', 'batter', 1, false),
  ('hh-02', 'team-hh', 'Akhil Naidu', 'keeper', 2, false),
  ('hh-03', 'team-hh', 'Prithvi Raju', 'batter', 3, false),
  ('hh-04', 'team-hh', 'Farhan Mirza', 'allrounder', 4, true),
  ('hh-05', 'team-hh', 'Sreejith Rao', 'batter', 5, false),
  ('hh-06', 'team-hh', 'Chaitanya V', 'allrounder', 6, true),
  ('hh-07', 'team-hh', 'Bhanu Teja', 'bowler', 7, true),
  ('hh-08', 'team-hh', 'Imran Ali', 'bowler', 8, true),
  ('hh-09', 'team-hh', 'Harish Goud', 'bowler', 9, true),
  ('hh-10', 'team-hh', 'Vamsi Krishna', 'bowler', 10, true),
  ('hh-11', 'team-hh', 'Sandeep Reddy', 'bowler', 11, true)
ON CONFLICT (id) DO NOTHING;

-- Primary live demonstration match (ID: demo)
INSERT INTO public.matches (
  id, name, venue, format, status, team_a_id, team_b_id, current_cycle, max_overs, started_at
)
VALUES (
  'demo',
  'Mumbai Mavericks vs Bengaluru Blaze',
  'Krikbuzz Cyber Arena, Mumbai',
  'T6 Blitz Demo',
  'live',
  'team-mm',
  'team-bb',
  1,
  6,
  NOW()
)
ON CONFLICT (id) DO NOTHING;

-- Initial innings for demo match cycle 1
INSERT INTO public.innings (match_id, cycle, innings_number, batting_team_id, bowling_team_id, status)
VALUES ('demo', 1, 1, 'team-mm', 'team-bb', 'live')
ON CONFLICT (match_id, cycle, innings_number) DO NOTHING;

UPDATE public.matches
SET current_innings_id = (
  SELECT id FROM public.innings
  WHERE match_id = 'demo' AND cycle = 1 AND innings_number = 1
)
WHERE id = 'demo' AND current_innings_id IS NULL;

-- Upcoming showcase T20 fixtures (with future kickoff timestamps for live countdowns)
INSERT INTO public.matches (
  id, name, venue, format, status, team_a_id, team_b_id, current_cycle, max_overs, started_at
)
VALUES
  (
    'cc-vs-kk-2026',
    'Chennai Chargers vs Kolkata Kings',
    'Marina Dome, Chennai',
    'T20 Match 12',
    'upcoming',
    'team-cc',
    'team-kk',
    1,
    20,
    NOW() + INTERVAL '2 hours 30 minutes'
  ),
  (
    'hh-vs-dd-t20',
    'Hyderabad Hawks vs Delhi Dynamos',
    'Deccan Arena, Hyderabad',
    'T20 Match 13',
    'upcoming',
    'team-hh',
    'team-dd',
    1,
    20,
    NOW() + INTERVAL '20 hours'
  ),
  (
    'bb-vs-cc-t20',
    'Bengaluru Blaze vs Chennai Chargers',
    'Chinnaswamy Bowl, Bengaluru',
    'T20 Match 14',
    'upcoming',
    'team-bb',
    'team-cc',
    1,
    20,
    NOW() + INTERVAL '1 day 22 hours'
  ),
  (
    'kk-vs-mm-t20',
    'Kolkata Kings vs Mumbai Mavericks',
    'Eden Nights Stadium, Kolkata',
    'T20 Match 15',
    'upcoming',
    'team-kk',
    'team-mm',
    1,
    20,
    NOW() + INTERVAL '2 days 20 hours'
  )
ON CONFLICT (id) DO NOTHING;

-- Completed showcase match with persisted historical balls
INSERT INTO public.matches (
  id, name, venue, format, status, team_a_id, team_b_id, current_cycle, max_overs, last_seq, result_text, started_at, completed_at
)
VALUES (
  'dd-vs-hh-archive',
  'Delhi Dynamos vs Hyderabad Hawks',
  'Capital Stadium, New Delhi',
  'T6 Blitz Archive',
  'completed',
  'team-dd',
  'team-hh',
  1,
  1,
  11,
  'Hyderabad Hawks won by 10 wickets',
  NOW() - INTERVAL '2 hours',
  NOW() - INTERVAL '1 hour'
)
ON CONFLICT (id) DO NOTHING;

-- Seed completed archive innings + balls only if none exist yet
DO $$
DECLARE
  v_inn1 UUID;
  v_inn2 UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.innings WHERE match_id = 'dd-vs-hh-archive') THEN
    INSERT INTO public.innings (match_id, cycle, innings_number, batting_team_id, bowling_team_id, status)
    VALUES ('dd-vs-hh-archive', 1, 1, 'team-dd', 'team-hh', 'completed')
    RETURNING id INTO v_inn1;

    INSERT INTO public.innings (match_id, cycle, innings_number, batting_team_id, bowling_team_id, target_runs, status)
    VALUES ('dd-vs-hh-archive', 1, 2, 'team-hh', 'team-dd', 16, 'completed')
    RETURNING id INTO v_inn2;

    UPDATE public.matches SET current_innings_id = v_inn2 WHERE id = 'dd-vs-hh-archive';

    INSERT INTO public.balls (match_id, innings_id, cycle, innings_number, seq, over_number, ball_number, batter_id, non_striker_id, bowler_id, batter_runs, extras, extra_type, total_runs, wicket, wicket_type, dismissed_player_id, legal_delivery, timestamp)
    VALUES
      ('dd-vs-hh-archive', v_inn1, 1, 1, 1, 1, 1, 'dd-01', 'dd-02', 'hh-07', 4, 0, NULL, 4, false, NULL, NULL, true, NOW() - INTERVAL '90 minutes'),
      ('dd-vs-hh-archive', v_inn1, 1, 1, 2, 1, 2, 'dd-01', 'dd-02', 'hh-07', 1, 0, NULL, 1, false, NULL, NULL, true, NOW() - INTERVAL '89 minutes'),
      ('dd-vs-hh-archive', v_inn1, 1, 1, 3, 1, 3, 'dd-02', 'dd-01', 'hh-07', 6, 0, NULL, 6, false, NULL, NULL, true, NOW() - INTERVAL '88 minutes'),
      ('dd-vs-hh-archive', v_inn1, 1, 1, 4, 1, 4, 'dd-02', 'dd-01', 'hh-07', 0, 0, NULL, 0, true, 'bowled', 'dd-02', true, NOW() - INTERVAL '87 minutes'),
      ('dd-vs-hh-archive', v_inn1, 1, 1, 5, 1, 5, 'dd-03', 'dd-01', 'hh-07', 2, 0, NULL, 2, false, NULL, NULL, true, NOW() - INTERVAL '86 minutes'),
      ('dd-vs-hh-archive', v_inn1, 1, 1, 6, 1, 6, 'dd-03', 'dd-01', 'hh-07', 2, 0, NULL, 2, false, NULL, NULL, true, NOW() - INTERVAL '85 minutes'),
      ('dd-vs-hh-archive', v_inn2, 1, 2, 7, 1, 1, 'hh-01', 'hh-02', 'dd-07', 6, 0, NULL, 6, false, NULL, NULL, true, NOW() - INTERVAL '75 minutes'),
      ('dd-vs-hh-archive', v_inn2, 1, 2, 8, 1, 2, 'hh-01', 'hh-02', 'dd-07', 4, 0, NULL, 4, false, NULL, NULL, true, NOW() - INTERVAL '74 minutes'),
      ('dd-vs-hh-archive', v_inn2, 1, 2, 9, 1, 3, 'hh-01', 'hh-02', 'dd-07', 1, 0, NULL, 1, false, NULL, NULL, true, NOW() - INTERVAL '73 minutes'),
      ('dd-vs-hh-archive', v_inn2, 1, 2, 10, 1, 4, 'hh-02', 'hh-01', 'dd-07', 1, 0, NULL, 1, false, NULL, NULL, true, NOW() - INTERVAL '72 minutes'),
      ('dd-vs-hh-archive', v_inn2, 1, 2, 11, 1, 5, 'hh-01', 'hh-02', 'dd-07', 4, 0, NULL, 4, false, NULL, NULL, true, NOW() - INTERVAL '71 minutes');
  END IF;
END $$;
