--liquibase formatted sql

--changeset catalog:002-create-products dbms:h2
CREATE TABLE products (
    id   BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(500) NOT NULL,
    CONSTRAINT products_name_length CHECK (CHAR_LENGTH(name) BETWEEN 1 AND 500)
);
--rollback DROP TABLE products;
