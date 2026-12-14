ALTER TABLE op.tbl_user ADD COLUMN IF NOT EXISTS is2fa BOOLEAN DEFAULT false;
ALTER TABLE op.tbl_user ADD COLUMN IF NOT EXISTS code TEXT;
ALTER TABLE op.tbl_user ADD COLUMN IF NOT EXISTS dtcode timestamp;

DROP VIEW op.view_user;
CREATE VIEW op.view_user AS
	SELECT
		a.id,
		a.name,
		a.language,
		a.gender,
		a.photo,
		a.search,
		a.email,
		a.color,
		a.interface,
		a.unread,
		a.darkmode,
		a.logged,
		a.sounds,
		a.notifications,
		a.sa,
		a.isdisabled,
		a.isinactive,
		a.dtbirth,
		a.dtlogged,
		a.dtpassword,
		a.dtcreated,
		a.dtupdated,
		a.dtnotified,
		array_to_string(ARRAY( SELECT b.name FROM op.tbl_group b WHERE (b.id IN ( SELECT c.groupid FROM op.tbl_user_group c WHERE c.userid = a.id))), ', '::text) AS groups,
		a.isonline,
		a.isconfirmed,
		a.is2fa
	FROM op.tbl_user a
		WHERE a.isremoved = false;