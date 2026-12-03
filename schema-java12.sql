-- Përkufizimi i funksionit ekzistues në Neon.
-- Kërkon tabelat public.udhetimet, public.kerkesat dhe public.profilet.
-- Kufizimi CHECK (vende >= 0) përcaktohet në schema.sql.
-- Trigger-i i njoftimeve përcaktohet në schema-java11.sql.

CREATE OR REPLACE FUNCTION public.prano_kerkesen(p_kerkesa_id bigint, p_shofer_id text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_udhetimi_id TEXT;
BEGIN
    -- Bllokojmë udhëtimin gjatë pranimit.
    SELECT u.id
    INTO v_udhetimi_id
    FROM udhetimet u
    JOIN kerkesat k ON k.udhetimi_id = u.id
    WHERE k.id = p_kerkesa_id
      AND u.shofer_id = p_shofer_id
      AND EXISTS (
          SELECT 1
          FROM profilet p
          WHERE p.github_id = p_shofer_id
            AND p.roli = 'shofer'
      )
    FOR UPDATE OF u;

    IF v_udhetimi_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Pranojmë vetëm kërkesën në pritje.
    UPDATE kerkesat
    SET statusi = 'e_pranuar'
    WHERE id = p_kerkesa_id
      AND statusi = 'ne_pritje'
      AND EXISTS (
          SELECT 1
          FROM udhetimet
          WHERE id = v_udhetimi_id
            AND vende > 0
      );

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- Zbresim vetëm një vend.
    UPDATE udhetimet
    SET vende = vende - 1
    WHERE id = v_udhetimi_id
      AND vende > 0;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Nuk ka vende të lira';
    END IF;

    RETURN TRUE;
END;
$function$;
