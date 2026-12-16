NEWSCHEMA('@User', 'language:lower,gender:{male|female},photo,*name,*email:Email,password,darkmode:Number,sounds:Boolean,notifications:Boolean,sa:Boolean,isconfirmed:Boolean,isdisabled:Boolean,isinactive:Boolean,iswelcome:Boolean,is2fa:Boolean,ispassword:Boolean,groups:[UID]');
NEWSCHEMA('@UserImport', 'name:String(100),email:String(200),groups:String(500),language:String(10)');

NEWACTION('Users|list', {
	name: 'List of users',
	route: '+API /setup/',
	action: function($) {
		var builder = DATA.list('op.view_user');
		builder.autoquery($.query, 'id:UID,groups,photo,language,gender,name,is2fa:Boolean,sa:Boolean,isonline:Boolean,unread:Number,isdisabled:Boolean,isconfirmed:Boolean,isinactive:Boolean,email,logged:Number,dtlogged:Date,dtcreated:Date,dtupdated:Date', 'dtcreated_desc', 100);
		builder.callback($);
	}
});

NEWACTION('Users|read', {
	name: 'Read user',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($,model) {

		var model = await DATA.read('op.tbl_user').id(model.id).where('isremoved=FALSE').error('@(User account not found)').promise($);

		delete model.token;
		delete model.password;
		delete model.code;
		delete model.dtcode;
		delete model.dttoken;

		var groups = await DATA.find('op.tbl_user_group').fields('groupid').where('userid', model.id).promise();
		model.groups = [];

		for (let m of groups)
			model.groups.push(m.groupid);

		$.callback(model);
	}
});

NEWACTION('Users|create', {
	name: 'Create user',
	route: '+API /setup/',
	input: '@User',
	action: async function($, model) {

		if (model.ispassword && !model.password) {
			$.invalid('password');
			return;
		}

		if (model.is2fa && !CONF.ismail) {
			$.invalid('@(Two-factor authentication needs a configured mail server)');
			return;
		}

		await DATA.check('op.tbl_user').where('email', model.email).where('isremoved=FALSE').error('@(E-mail address is already used)', true).promise($);

		var groups = model.groups || EMPTYARRAY;
		var iswelcome = model.iswelcome;

		if (model.ispassword)
			model.password = model.password.sha256(CONF.salt);
		else
			delete model.password;

		model.ispassword = undefined;
		model.iswelcome = undefined;
		model.groups = undefined;

		if (!model.language)
			model.language = null;

		model.id = UID();
		model.search = model.name.toSearch();
		model.dtcreated = NOW = new Date();
		model.token = FUNC.checksum(GUID(30));
		model.dttoken = NOW.add('7 days');

		if (!model.password)
			model.isreset = true;

		await DATA.insert('op.tbl_user', model).promise($);

		for (let m of groups) {
			let tmp = {};
			tmp.id = model.id + m;
			tmp.userid = model.id;
			tmp.groupid = m;
			await DATA.insert('op.tbl_user_group', tmp).promise($);
		}

		if (iswelcome) {
			if (!model.color)
				model.color = CONF.color;

			CONF.ismail && MAIL(model.email, '@(Welcome)', 'mail/welcome', model, NOOP, model.language || CONF.language || '');
		}

		$.success(model.id);
		$.audit('@(Created user) ' + model.id, '@(success)');
	}
});

NEWACTION('Users|import', {
	name: 'Import users',
	route: '+API /setup/',
	input: '*users:[@UserImport],groups:[UID],iswelcome:Boolean,test:Boolean',
	action: async function($, model) {

		if (model.users.length > 1000) {
			$.invalid('@(The file can have 1000 users at most)');
			return;
		}

		var groups = await DATA.find('op.tbl_group').fields('id,name').promise($);
		var users = await DATA.find('op.tbl_user').fields('email').where('isremoved=FALSE').promise($);
		var languages = Object.keys(Total.resources);
		var names = {};
		var used = {};
		var emails = {};
		var items = [];
		var valid = 0;

		for (let m of groups)
			m.name && (names[m.name.toLowerCase().trim()] = m.id);

		for (let m of users)
			m.email && (used[m.email.toLowerCase()] = 1);

		// Groups of the form, for every user
		var common = [];
		for (let id of (model.groups || EMPTYARRAY)) {
			if (groups.findItem('id', id))
				common.push(id);
		}

		for (let i = 0; i < model.users.length; i++) {

			let row = model.users[i];
			let item = { index: i, name: (row.name || '').trim(), email: (row.email || '').trim().toLowerCase(), language: (row.language || '').trim().toLowerCase(), groups: common.slice(0) };
			let error = '';
			let detail = '';

			// The form shows the text of every error code
			if (!item.name)
				error = 'name';
			else if (!item.email.isEmail())
				error = 'email';
			else if (emails[item.email])
				error = 'repeated';
			else if (used[item.email])
				error = 'used';
			else if (item.language && !languages.includes(item.language)) {
				error = 'language';
				detail = item.language;
			}

			if (!error && row.groups) {
				for (let name of row.groups.split(/[,;|]/)) {
					name = name.trim();
					if (!name)
						continue;
					let id = names[name.toLowerCase()];
					if (!id) {
						error = 'group';
						detail = name;
						break;
					}
					!item.groups.includes(id) && item.groups.push(id);
				}
			}

			item.email && (emails[item.email] = 1);
			item.error = error;
			item.detail = detail;
			!error && valid++;
			items.push(item);
		}

		if (model.test) {
			$.callback({ items: items, valid: valid });
			return;
		}

		var created = 0;

		for (let item of items) {

			if (item.error)
				continue;

			let user = {};
			user.id = UID();
			user.name = item.name;
			user.email = item.email;
			user.language = item.language || null;
			user.search = user.name.toSearch();
			user.dtcreated = NOW = new Date();
			user.token = FUNC.checksum(GUID(30));
			user.dttoken = NOW.add('7 days');
			user.isreset = true;

			await DATA.insert('op.tbl_user', user).promise($);

			for (let groupid of item.groups) {
				let tmp = {};
				tmp.id = user.id + groupid;
				tmp.userid = user.id;
				tmp.groupid = groupid;
				await DATA.insert('op.tbl_user_group', tmp).promise($);
			}

			if (model.iswelcome && CONF.ismail) {
				user.color = CONF.color;
				MAIL(user.email, '@(Welcome)', 'mail/welcome', user, NOOP, user.language || CONF.language || '');
			}

			created++;
		}

		$.success(created);
		$.audit('@(Imported users) ' + created, '@(success)');
	}
});

NEWACTION('Users|update', {
	name: 'Update user',
	route: '+API /setup/',
	input: '*id:UID, @User',
	action: async function($, model) {

		if (model.ispassword && !model.password) {
			$.invalid('password');
			return;
		}

		if (model.is2fa && !CONF.ismail) {
			$.invalid('@(Two-factor authentication needs a configured mail server)');
			return;
		}

		await DATA.check('op.tbl_user').where('email', model.email).where('id', '<>', model.id).where('isremoved=FALSE').error('@(E-mail address is already used)', true).promise($);

		var groups = model.groups || EMPTYARRAY;
		var iswelcome = model.iswelcome == true;

		if (model.ispassword)
			model.password = model.password.sha256(CONF.salt);
		else
			delete model.password;

		model.ispassword = undefined;
		model.iswelcome = undefined;
		model.groups = undefined;

		model.search = model.name.toSearch();
		model.dtupdated = NOW;

		if (iswelcome) {
			model.token = FUNC.checksum(GUID(30));
			model.dttoken = NOW.add('7 days');
		}

		if (!model.language)
			model.language = null;

		model.isprocessed = false;
		model.cache = null;
		model.cachefilter = null;

		await DATA.modify('op.tbl_user', model).id(model.id).error('@(User account not found)').where('isremoved=FALSE').promise($);
		await DATA.remove('op.tbl_user_group').where('userid', model.id).promise();

		// Read all groups from DB due to JSON imports
		groups = await DATA.find('op.tbl_group').in('id', groups).promise($);

		for (let m of groups) {
			let tmp = {};
			tmp.id = model.id + m.id;
			tmp.userid = model.id;
			tmp.groupid = m.id;
			await DATA.insert('op.tbl_user_group', tmp).promise($);
		}

		if (iswelcome) {
			if (!model.color)
				model.color = CONF.color;
			CONF.ismail && MAIL(model.email, '@(Welcome)', 'mail/welcome', model, NOOP, model.language || CONF.language || '');
		}

		$.success(model.id);
		$.audit('@(Updated user) ' + model.id, '@(success)');
	}
});

NEWACTION('Users|remove', {
	name: 'Remove user',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($, model) {
		await DATA.modify('op.tbl_user', { isprocessed: false, isonline: false, isremoved: true, dtremoved: NOW }).id(model.id).error('@(User account not found)').where('isremoved=FALSE').promise($);
		await DATA.remove('op.tbl_session').where('userid', model.id).promise($);
		MAIN.auth.refresh(model.id);
		$.success(model.id);
		$.audit('@(Removed user) ' + model.id, '@(success)');
	}
});

NEWACTION('Users|assign', {
	name: 'Assign a group',
	route: '+API /setup/',
	query: '*id:UID, *groupid:String',
	action: async function($) {

		var remove = $.query.groupid[0] === '-';
		var groupid = $.query.groupid.substring(1);
		var id = $.query.id + groupid;

		var is = await DATA.check('op.tbl_user_group').id(id).promise($);
		if (is) {
			if (remove) {
				await DATA.remove('op.tbl_user_group').id(id).promise($);
				FUNC.clearcache('G' + groupid);
			}
		} else {
			if (!remove) {
				await DATA.insert('op.tbl_user_group', { id: id, userid: $.query.id, groupid: groupid }).promise($);
				await DATA.modify('op.tbl_user', { cache: null, cachefilter: null }).id($.query.id).promise($);
			}
		}

		$.success();
	}
});

NEWACTION('Users|logout', {
	name: 'Logout user',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($,model) {

		await DATA.modify('op.tbl_user', { isonline: false }).id(model.id).error('@(User account not found)').where('isremoved=FALSE').promise($);
		await DATA.remove('op.tbl_session').where('userid', model.id).promise($);
		MAIN.auth.refresh(model.id);
		$.success(model.id);
	}
});
