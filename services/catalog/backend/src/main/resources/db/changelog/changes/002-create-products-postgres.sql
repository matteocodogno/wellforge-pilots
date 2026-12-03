--liquibase formatted sql

--changeset catalog:002-create-products dbms:postgresql
CREATE TABLE products (
    id   BIGSERIAL PRIMARY KEY,
    name TEXT      NOT NULL,
    CONSTRAINT products_name_length CHECK (char_length(name) BETWEEN 1 AND 500)
);
--rollback DROP TABLE products;

--changeset catalog:002-create-products-name-prefix-index dbms:postgresql
-- Serves the case-insensitive prefix filter AND the result order of product search
-- (specs/20261203-product-name-prefix-search/plan.md). The expression must stay
-- byte-identical to the query's, or the planner will not match it.
CREATE INDEX products_name_prefix_idx
    ON products ((upper(name COLLATE "und-x-icu")) COLLATE "C", id);
--rollback DROP INDEX products_name_prefix_idx;
