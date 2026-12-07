-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('DRAFT', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'PREPARATION', 'IN_PROGRESS', 'FINISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TournamentModality" AS ENUM ('INDIVIDUAL', 'PAIRS', 'TEAMS');

-- CreateEnum
CREATE TYPE "TournamentFormat" AS ENUM ('SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'ROUND_ROBIN', 'GROUPS_KNOCKOUT', 'GROUPS_POINTS', 'QUALIFIER_SEMIS_FINAL', 'POINTS_LEADERBOARD', 'CUSTOM');

-- CreateEnum
CREATE TYPE "TournamentRegistrationMode" AS ENUM ('INDIVIDUAL', 'TEAM');

-- CreateEnum
CREATE TYPE "TournamentTeamFormation" AS ENUM ('MANUAL', 'RANDOM');

-- CreateEnum
CREATE TYPE "TournamentPlayerStatus" AS ENUM ('REGISTERED', 'WAITLIST', 'CHECKED_IN', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "TournamentStageType" AS ENUM ('POINTS', 'ROUND_ROBIN', 'SINGLE_ELIM', 'DOUBLE_ELIM');

-- CreateEnum
CREATE TYPE "TournamentStageStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'FINISHED');

-- CreateEnum
CREATE TYPE "TournamentMatchStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'FINISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TournamentResultStatus" AS ENUM ('NONE', 'PROVISIONAL', 'CONFIRMED');

-- CreateTable
CREATE TABLE "tournament_events" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "date" DATE NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT,
    "location" TEXT,
    "cover_image_url" TEXT,
    "allow_multiple_tournaments" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournament_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournaments" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "template_key" TEXT,
    "description" TEXT,
    "cover_image_url" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT,
    "location" TEXT,
    "rules" TEXT,
    "prizes" JSONB NOT NULL DEFAULT '[]',
    "prize_places" INTEGER NOT NULL DEFAULT 3,
    "status" "TournamentStatus" NOT NULL DEFAULT 'DRAFT',
    "modality" "TournamentModality" NOT NULL DEFAULT 'INDIVIDUAL',
    "team_size" INTEGER NOT NULL DEFAULT 1,
    "min_participants" INTEGER NOT NULL DEFAULT 2,
    "max_participants" INTEGER,
    "players_per_match" INTEGER NOT NULL DEFAULT 2,
    "stations" INTEGER NOT NULL DEFAULT 1,
    "registration_mode" "TournamentRegistrationMode" NOT NULL DEFAULT 'INDIVIDUAL',
    "team_formation" "TournamentTeamFormation" NOT NULL DEFAULT 'MANUAL',
    "format" "TournamentFormat" NOT NULL DEFAULT 'SINGLE_ELIMINATION',
    "config" JSONB NOT NULL DEFAULT '{}',
    "is_public" BOOLEAN NOT NULL DEFAULT true,
    "structure_confirmed_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "event_id" TEXT,
    "responsible_id" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_organizers" (
    "tournament_id" TEXT NOT NULL,
    "participant_id" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournament_organizers_pkey" PRIMARY KEY ("tournament_id","participant_id")
);

-- CreateTable
CREATE TABLE "tournament_entries" (
    "id" TEXT NOT NULL,
    "tournament_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "seed" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournament_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_players" (
    "id" TEXT NOT NULL,
    "tournament_id" TEXT NOT NULL,
    "participant_id" TEXT,
    "display_name" TEXT NOT NULL,
    "alias" TEXT,
    "status" "TournamentPlayerStatus" NOT NULL DEFAULT 'REGISTERED',
    "waitlist_position" INTEGER,
    "checked_in_at" TIMESTAMP(3),
    "registered_via" TEXT NOT NULL DEFAULT 'ADMIN',
    "entry_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournament_players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_stages" (
    "id" TEXT NOT NULL,
    "tournament_id" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "type" "TournamentStageType" NOT NULL,
    "status" "TournamentStageStatus" NOT NULL DEFAULT 'PENDING',
    "config" JSONB NOT NULL DEFAULT '{}',
    "generated_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournament_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_groups" (
    "id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "tournament_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_group_entries" (
    "group_id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "seed" INTEGER NOT NULL DEFAULT 0,
    "tiebreak_rank" INTEGER,

    CONSTRAINT "tournament_group_entries_pkey" PRIMARY KEY ("group_id","entry_id")
);

-- CreateTable
CREATE TABLE "tournament_matches" (
    "id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "group_id" TEXT,
    "bracket" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "status" "TournamentMatchStatus" NOT NULL DEFAULT 'PENDING',
    "result_status" "TournamentResultStatus" NOT NULL DEFAULT 'NONE',
    "is_bye" BOOLEAN NOT NULL DEFAULT false,
    "is_tiebreaker" BOOLEAN NOT NULL DEFAULT false,
    "station" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "notes" TEXT,
    "winner_entry_id" TEXT,
    "loser_entry_id" TEXT,
    "next_match_id" TEXT,
    "next_slot" INTEGER,
    "loser_next_match_id" TEXT,
    "loser_next_slot" INTEGER,
    "confirmed_by_id" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournament_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_match_slots" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "entry_id" TEXT,
    "is_bye" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "kills" INTEGER,
    "deaths" INTEGER,
    "assists" INTEGER,
    "score" DOUBLE PRECISION,

    CONSTRAINT "tournament_match_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_logs" (
    "id" TEXT NOT NULL,
    "tournament_id" TEXT NOT NULL,
    "participant_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournament_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tournament_events_date_idx" ON "tournament_events"("date");

-- CreateIndex
CREATE UNIQUE INDEX "tournaments_slug_key" ON "tournaments"("slug");

-- CreateIndex
CREATE INDEX "tournaments_status_idx" ON "tournaments"("status");

-- CreateIndex
CREATE INDEX "tournaments_start_date_idx" ON "tournaments"("start_date");

-- CreateIndex
CREATE INDEX "tournaments_event_id_idx" ON "tournaments"("event_id");

-- CreateIndex
CREATE INDEX "tournament_entries_tournament_id_idx" ON "tournament_entries"("tournament_id");

-- CreateIndex
CREATE INDEX "tournament_players_tournament_id_status_idx" ON "tournament_players"("tournament_id", "status");

-- CreateIndex
CREATE INDEX "tournament_players_entry_id_idx" ON "tournament_players"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_players_tournament_id_participant_id_key" ON "tournament_players"("tournament_id", "participant_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_stages_tournament_id_order_key" ON "tournament_stages"("tournament_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_groups_stage_id_order_key" ON "tournament_groups"("stage_id", "order");

-- CreateIndex
CREATE INDEX "tournament_group_entries_entry_id_idx" ON "tournament_group_entries"("entry_id");

-- CreateIndex
CREATE INDEX "tournament_matches_group_id_idx" ON "tournament_matches"("group_id");

-- CreateIndex
CREATE INDEX "tournament_matches_status_idx" ON "tournament_matches"("status");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_matches_stage_id_bracket_round_order_key" ON "tournament_matches"("stage_id", "bracket", "round", "order");

-- CreateIndex
CREATE INDEX "tournament_match_slots_entry_id_idx" ON "tournament_match_slots"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_match_slots_match_id_slot_key" ON "tournament_match_slots"("match_id", "slot");

-- CreateIndex
CREATE INDEX "tournament_logs_tournament_id_created_at_idx" ON "tournament_logs"("tournament_id", "created_at");

-- AddForeignKey
ALTER TABLE "tournament_events" ADD CONSTRAINT "tournament_events_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "participants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "tournament_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_responsible_id_fkey" FOREIGN KEY ("responsible_id") REFERENCES "participants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "participants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_organizers" ADD CONSTRAINT "tournament_organizers_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_organizers" ADD CONSTRAINT "tournament_organizers_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_entries" ADD CONSTRAINT "tournament_entries_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_players" ADD CONSTRAINT "tournament_players_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_players" ADD CONSTRAINT "tournament_players_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_players" ADD CONSTRAINT "tournament_players_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "tournament_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_stages" ADD CONSTRAINT "tournament_stages_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_groups" ADD CONSTRAINT "tournament_groups_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "tournament_stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_group_entries" ADD CONSTRAINT "tournament_group_entries_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "tournament_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_group_entries" ADD CONSTRAINT "tournament_group_entries_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "tournament_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_matches" ADD CONSTRAINT "tournament_matches_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "tournament_stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_matches" ADD CONSTRAINT "tournament_matches_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "tournament_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_matches" ADD CONSTRAINT "tournament_matches_confirmed_by_id_fkey" FOREIGN KEY ("confirmed_by_id") REFERENCES "participants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_match_slots" ADD CONSTRAINT "tournament_match_slots_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "tournament_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_match_slots" ADD CONSTRAINT "tournament_match_slots_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "tournament_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_logs" ADD CONSTRAINT "tournament_logs_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_logs" ADD CONSTRAINT "tournament_logs_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
