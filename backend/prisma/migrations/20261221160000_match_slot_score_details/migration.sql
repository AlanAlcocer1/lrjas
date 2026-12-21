-- Desglose del marcador por integrante y canción (Just Dance por parejas).
ALTER TABLE "tournament_match_slots" ADD COLUMN "score_details" JSONB;
