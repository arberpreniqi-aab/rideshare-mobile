CREATE TABLE IF NOT EXISTS njoftimet (
    id BIGSERIAL PRIMARY KEY,
    kerkesa_id BIGINT NOT NULL REFERENCES kerkesat(id),
    marresi_id TEXT NOT NULL REFERENCES profilet(github_id),
    lloji TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ,
    UNIQUE (kerkesa_id, lloji)
);

CREATE OR REPLACE FUNCTION krijo_njoftimin()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.statusi IS DISTINCT FROM NEW.statusi
       AND NEW.statusi = 'e_pranuar' THEN
        INSERT INTO njoftimet
            (kerkesa_id, marresi_id, lloji)
        VALUES
            (NEW.id, NEW.udhetari_id, 'e_pranuar')
        ON CONFLICT (kerkesa_id, lloji) DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_njoftimet_java11
AFTER UPDATE OF statusi ON kerkesat
FOR EACH ROW
EXECUTE FUNCTION krijo_njoftimin();
