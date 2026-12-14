DO $simoa_migration$
DECLARE
    column_info record;
    default_value text;
BEGIN
    FOR column_info IN
        SELECT table_name, column_name, column_default
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND data_type = 'boolean'
    LOOP
        EXECUTE format(
            'ALTER TABLE %I.%I ALTER COLUMN %I DROP DEFAULT',
            current_schema(), column_info.table_name, column_info.column_name
        );
        EXECUTE format(
            'ALTER TABLE %I.%I ALTER COLUMN %I TYPE smallint USING CASE WHEN %I THEN 1 ELSE 0 END',
            current_schema(), column_info.table_name, column_info.column_name, column_info.column_name
        );

        IF column_info.column_default = 'true' THEN
            EXECUTE format(
                'ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT 1',
                current_schema(), column_info.table_name, column_info.column_name
            );
        ELSIF column_info.column_default = 'false' THEN
            EXECUTE format(
                'ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT 0',
                current_schema(), column_info.table_name, column_info.column_name
            );
        END IF;
    END LOOP;

    FOR column_info IN
        SELECT c.table_name, c.column_name, c.column_default
        FROM information_schema.columns AS c
        JOIN pg_namespace AS n ON n.nspname = c.table_schema
        JOIN pg_type AS t ON t.typnamespace = n.oid AND t.typname = c.udt_name
        WHERE c.table_schema = current_schema()
          AND t.typtype = 'e'
    LOOP
        EXECUTE format(
            'ALTER TABLE %I.%I ALTER COLUMN %I DROP DEFAULT',
            current_schema(), column_info.table_name, column_info.column_name
        );
        EXECUTE format(
            'ALTER TABLE %I.%I ALTER COLUMN %I TYPE varchar USING %I::text',
            current_schema(), column_info.table_name, column_info.column_name, column_info.column_name
        );

        IF column_info.column_default IS NOT NULL THEN
            default_value := trim(both '''' from split_part(column_info.column_default, '::', 1));
            EXECUTE format(
                'ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT %L',
                current_schema(), column_info.table_name, column_info.column_name, default_value
            );
        END IF;
    END LOOP;
END
$simoa_migration$;
