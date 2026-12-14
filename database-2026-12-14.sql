-- Expiration of the links in Welcome and Reset password emails
ALTER TABLE op.tbl_user ADD COLUMN IF NOT EXISTS dttoken timestamp;

-- Service token for the upload of images without a session
INSERT INTO op.cl_config (id, value, type, name) VALUES('servicetoken', md5(random()::text), 'string', 'Service token for the upload of images without a session') ON CONFLICT (id) DO NOTHING;
