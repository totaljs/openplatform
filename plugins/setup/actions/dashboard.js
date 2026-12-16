NEWACTION('Dashboard|stats', {
	name: 'Stats',
	route: '+API /setup/',
	action: async function($) {

		var data = {};
		var stats;

		data.sessions = await DATA.count('op.tbl_session').where('dtexpire>NOW()').promise($);
		data.total = {};

		stats = (await DATA.query('SELECT MAX(maxlogged)::int4 AS maxlogged, SUM(desktop)::int4 AS desktop, SUM(mobile)::int4 AS mobile FROM op.tbl_visitor').promise($))[0] || EMPTYARRAY;

		data.total.maxlogged = stats.maxlogged || 0;
		data.total.desktop = stats.desktop || 0;
		data.total.mobile = stats.mobile || 0;

		stats = (await DATA.query('SELECT maxlogged, desktop, mobile FROM op.tbl_visitor WHERE id=' + NOW.format('yyyyMMdd')).promise($))[0] || EMPTYARRAY;

		data.today = {};
		data.today.maxlogged = stats.maxlogged || 0;
		data.today.desktop = stats.desktop || 0;
		data.today.mobile = stats.mobile || 0;

		// The last 30 days, days without stats are zero
		var from = NOW.add('-29 days');
		var days = await DATA.query('SELECT id, maxlogged, desktop, mobile FROM op.tbl_visitor WHERE id>=' + from.format('yyyyMMdd')).promise($);

		data.days = [];

		for (var i = 0; i < 30; i++) {
			var date = from.add(i + ' days');
			var day = days.findItem('id', +date.format('yyyyMMdd'));
			data.days.push({ date: date.format('yyyy-MM-dd'), maxlogged: day ? day.maxlogged : 0, desktop: day ? day.desktop : 0, mobile: day ? day.mobile : 0 });
		}

		data.yesterday = data.days[28].maxlogged;

		// Devices of the open sessions
		data.devices = await DATA.query('SELECT device, COUNT(1)::int4 AS count FROM op.tbl_session WHERE dtexpire>NOW() GROUP BY device').promise($);

		// The most opened apps
		data.apps = await DATA.find('op.tbl_app').fields('id,name,icon,logged').where('isremoved=FALSE AND logged>0').sort('logged', true).take(10).promise($);

		data.feedback = await DATA.count('op.tbl_feedback').where('iscomplete=FALSE').promise($);
		data.online = await DATA.count('op.tbl_session').where('isonline=TRUE').promise($);
		data.users = await DATA.count('op.tbl_user').where('isremoved=FALSE').promise($);
		data.active = await DATA.count('op.tbl_user').where("isremoved=FALSE AND dtlogged>NOW()-INTERVAL '30 days'").promise($);

		var consumption = F.consumption;

		data.memory = consumption.memory;
		data.date = consumption.date;
		data.clients = MAIN.ws ? MAIN.ws.online : 0;
		data.sync = !!CONF.sync;

		$.callback(data);
	}
});