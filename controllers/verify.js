const ERR_INVALID = 'Invalid token';
const SchemaNotification = 'body:String, path:String, icon:Icon, color:Color'.toJSONSchema();

exports.install = function() {

	// 3rd party apps
	ROUTE('GET    /verify/',  verify);
	ROUTE('POST   /notify/',  notify);
	ROUTE('GET    /session/', session);

};

async function verify($) {

	var reqtoken = $.query.token;
	var restoken = $.headers['x-token'];

	$.status = 401;

	var index = reqtoken.lastIndexOf('~');
	var sign = reqtoken.substring(index + 1);

	reqtoken = reqtoken.substring(0, index);

	if (!restoken || !reqtoken) {
		$.invalid('Invalid token');
		return;
	}

	// Internal in-memory cache: it answers only the caller that sends the same secrets as the session
	var cachekey = 'verify|' + reqtoken;
	var cached = MAIN.cache[cachekey];
	if (cached && cached.sign === sign && cached.restoken === restoken) {
		$.status = 200;
		$.jsonstring(cached.value);
		return;
	}

	var reqarr = reqtoken.split('X');
	if (FUNC.checksum(reqarr[0] + 'X' + reqarr[1]) !== reqtoken) {
		$.invalid(ERR_INVALID);
		return;
	}

	var session = await DATA.read('op.tbl_app_session').id(reqarr[0]).error('Invalid token session').promise($);
	if (session.reqtoken !== sign || session.restoken !== restoken) {
		$.invalid(ERR_INVALID);
		return;
	}

	var app = await DATA.read('op.tbl_app').fields('id,allow,reqtoken,restoken,isexternal').id(session.appid).error('Invalid token session').promise($);
	if (app.allow && app.allow.length) {
		if (!app.allow.includes($.ip)) {
			$.invalid('Not allowed IP address');
			return;
		}
	}

	var user = await DATA.read('op.tbl_user').fields('id,email,name,photo,sa,gender,reference,language,color,interface,darkmode,sounds,notifications,dtbirth,dtcreated,dtupdated,isonline,isdisabled,isinactive').id(session.userid).where('isremoved=FALSE').error('User not found').promise($);

	if (user.isdisabled) {
		$.invalid('User has been disabled');
		return;
	}

	if (user.isinactive) {
		$.invalid('User is inactive');
		return;
	}

	var userappid = user.id + app.id;
	var userapp = await DATA.read('op.tbl_user_app').fields('notify').id(userappid).promise();

	if (!userapp) {
		userapp = FUNC.makenotify(app, user.id);
		userapp.id = userappid;
		userapp.appid = session.appid;
		userapp.userid = user.id;
		await DATA.insert('op.tbl_user_app', userapp).promise();
	}

	if (!userapp.notify) {
		userapp = FUNC.makenotify(app, user.id);
		userapp.dtupdated = NOW;
		await DATA.modify('op.tbl_user_app', userapp).id(userappid).promise();
	}

	// Clean useless fields
	user.isinactive = undefined;
	user.isdisabled = undefined;
	user.isonline = undefined;

	if (user.photo)
		user.photo = CONF.url + user.photo;

	if (!user.language)
		user.language = CONF.language;

	if (!user.color)
		user.color = CONF.color;

	FUNC.permissions(user.id, async function(data) {

		user.openplatformid = CONF.id;
		user.openplatform = CONF.url;
		user.appid = session.appid;
		user.ssid = FUNC.checksum(session.id + 'X' + session.sessionid);

		if (user.notifications)
			user.notify = userapp.notify;

		user.permissions = data.permissions[app.id] || EMPTYARRAY;
		user.iframe = app.isexternal ? false : true;
		user.groups = data.groups;

		user.platform = {};

		if (CONF.icon)
			user.platform.logo = CONF.url + CONF.icon;

		user.platform.name = CONF.name;
		user.platform.groups = await DATA.find('op.tbl_group').fields('id,name').sort('name').promise($);
		user.platform.apps = await DATA.find('op.tbl_app').fields('id,name,icon,color,reference').sort('name').where('isremoved=FALSE and isdisabled=FALSE').in('id', data.apps).promise($);

		$.transform('verify', user, function(err, user) {

			// Compress data
			for (var key in user) {
				var val = user[key];
				if (val == null || val === '')
					user[key] = undefined;
			}

			var value = JSON.stringify(user);
			MAIN.cache[cachekey] = { sign: sign, restoken: restoken, value: value };
			$.status = 200;
			$.jsonstring(value);

		});

	});
}

async function notify($) {

	var reqtoken = $.query.token;
	var restoken = $.headers['x-token'];
	var id;

	$.response.status = 401;

	if (!restoken || !reqtoken) {
		$.invalid(ERR_INVALID);
		return;
	}

	var tmp = SchemaNotification.transform($.body);
	if (tmp.error) {
		$.invalid(tmp.error);
		return;
	}

	$.body = tmp.response;

	// Internal in-memory cache
	var cachekey = 'notify|' + reqtoken + '|' + restoken;

	if (MAIN.cache[cachekey]) {
		$.response.status = 200;
		id = await makenotification($, MAIN.cache[cachekey]);
		$.success(id);
		return;
	}

	var reqtokenerr = 'err' + cachekey;

	if (MAIN.cache[reqtokenerr]) {
		$.invalid(MAIN.cache[reqtokenerr]);
		return;
	}

	var reqarr = reqtoken.split('X');

	if (FUNC.checksum(reqarr[0] + 'X' + reqarr[1]) !== reqtoken) {
		MAIN.cache[reqtokenerr] = ERR_INVALID;
		$.invalid(ERR_INVALID);
		return;
	}

	var userapp = await DATA.read('op.tbl_user_app').fields('userid,appid,notifytoken,notifications').id(reqarr[0]).promise($);

	if (!userapp || restoken !== userapp.notifytoken) {
		MAIN.cache[reqtokenerr] = ERR_INVALID;
		$.invalid(ERR_INVALID);
		return;
	}

	if (!userapp.notifications) {
		MAIN.cache[reqtokenerr] = 'Not allowed notifications';
		$.invalid(MAIN.cache[reqtokenerr]);
		return;
	}

	var user = await DATA.read('op.tbl_user').fields('name,email,notifications,isremoved,isconfirmed,isdisabled,isinactive').id(userapp.userid).promise($);

	if (!user || user.isremoved || !user.isconfirmed || user.isdisabled || user.isinactive) {
		MAIN.cache[reqtokenerr] = ERR_INVALID;
		$.invalid(ERR_INVALID);
		return;
	}

	if (!user.notifications) {
		MAIN.cache[reqtokenerr] = 'Not allowed notifications';
		$.invalid(MAIN.cache[reqtokenerr]);
		return;
	}

	var app = await DATA.read('op.tbl_app').id(userapp.appid).fields('allow,name,icon,color').promise();
	if (app.allow && app.allow.length && app.allow.indexOf($.ip) === -1) {
		MAIN.cache[reqtokenerr] = 'Not allowed IP address';
		$.invalid(MAIN.cache[reqtokenerr]);
		return;
	}

	userapp.user = user.name;
	userapp.email = user.email;
	userapp.name = app.name;
	userapp.icon = app.icon;
	userapp.color = app.color;

	$.response.status = 200;
	userapp.notifytoken = undefined;
	MAIN.cache[cachekey] = userapp;
	id = await makenotification($, userapp);

	if (id)
		$.success(id);
	else
		$.invalid('@(Invalid data)');
}

function makenotificationunread(user) {
	user.unread++;
}

NEWPUBLISH('Notifications.create', 'id,userid,appid,body,path,app,user,email,color,icon,dtcreated');

async function makenotification($, userapp) {

	var data = $.body;
	var model = {};

	model.id = UID();
	model.userid = userapp.userid;
	model.appid = userapp.appid;
	model.body = data.body || '';
	model.path = data.path;
	model.name = userapp.name;
	model.color = data.color || userapp.color;
	model.icon = data.icon || userapp.icon;
	model.dtcreated = NOW = new Date();

	model = await $.transform('notify', model);

	await DATA.insert('op.tbl_notification', model).promise();

	if (model.body)
		await DATA.query('UPDATE op.tbl_user SET unread=unread+1 WHERE id={0}'.format(PG_ESCAPE(userapp.userid))).promise();

	MAIN.auth.update(model.userid, makenotificationunread);

	if (CONF.$tms) {
		model.app = model.name;
		model.user = userapp.name;
		model.email = userapp.email;
		model.name = undefined;
		PUBLISH('Notifications.create', model);
	}

	return model.id;
}

async function session($) {

	var session = $.query.ssid || $.query.openplatformid || $.query.token || $.query.session;

	if (!session) {
		$.invalid('@(Invalid token)');
		return;
	}

	var arr = session.split('X');

	if (FUNC.checksum(arr[0] + 'X' + arr[1]) !== session) {
		$.invalid('@(Invalid token)');
		return;
	}

	var user = await DATA.query('SELECT b.id,b.language,b.name,b.color,b.sa,a.isonline FROM op.tbl_session a INNER JOIN op.tbl_user b ON b.id=a.userid AND b.isremoved=FALSE AND b.isdisabled=FALSE AND b.isinactive=FALSE WHERE a.id={0} AND dtexpire>=NOW()'.format(PG_ESCAPE(arr[1]))).first().promise($);
	if (user) {
		user = await $.transform('session', user);
		$.json(user);
	} else
		$.invalid('@(Invalid token)');
}