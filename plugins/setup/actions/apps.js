NEWSCHEMA('@Apps/Permissions', 'id,*name,*value,sortindex:Number');
NEWSCHEMA('@Apps', '*name,color:Color,icon:Icon,meta:URL,*url:URL,*reqtoken,*restoken,sortindex:Number,notifications:Boolean,isbookmark:Boolean,isnewtab:Boolean,isscrollbar:Boolean,isdisabled:Boolean,isexternal:Boolean,permissions:[@Apps/Permissions]');

NEWACTION('Apps|list', {
	name: 'List of apps',
	route: '+API /setup/',
	action: function($) {
		DATA.find('op.tbl_app').autoquery($.query, 'id:UID,name,url,color,icon,notifications:Boolean,isexternal:Boolean,isbookmark:Boolean,isnewtab:Boolean,isdisabled:Boolean,url:URL,logged:Number,dtlogged:Date,dtcreated:Date,dtupdated:Date', 'name', 1000).where('isremoved=FALSE').callback($);
	}
});

NEWACTION('Apps|read', {
	name: 'Read app',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($,model) {
		var response = await DATA.read('op.tbl_app').id(model.id).where('isremoved=FALSE').error('@(App not found)').promise($);
		response.cache = undefined;
		response.permissions = await DATA.find('op.tbl_app_permission').fields('id,name,value,sortindex').where('appid', response.id).promise($);
		$.callback(response);
	}
});

NEWACTION('Apps|create', {
	name: 'Create app',
	route: '+API /setup/',
	input: '@Apps',
	action: async function($, model) {

		var permissions = model.permissions || [];

		model.permissions = undefined;
		model.id = UID();
		model.dtcreated = NOW;

		if (!model.sortindex)
			model.sortindex = (await DATA.count('op.tbl_app').promise()) + 1;

		await DATA.insert('op.tbl_app', model).promise($);

		for (let m of permissions) {
			if (!m.id || m.id[0] === '_')
				m.id = UID();
			m.appid = model.id;
			await DATA.insert('op.tbl_app_permission', m).promise($);
		}

		$.success(model.id);

		// Secrets must not be stored in the audit log
		delete model.reqtoken;
		delete model.restoken;
		$.audit('@(Created app) ' + model.id, '@(success)');
	}
});

NEWACTION('Apps|update', {
	name: 'Update app',
	route: '+API /setup/',
	input: '*id:UID, @Apps',
	action: async function($, model) {

		var newpermissions = model.permissions || [];

		if (model.isbookmark)
			newpermissions = EMPTYARRAY;

		model.permissions = undefined;
		model.dtupdated = NOW;
		model.isprocessed = false;

		await DATA.modify('op.tbl_app', model).id(model.id).error('@(App not found)').where('isremoved=FALSE').promise($);

		var oldpermissions = await DATA.find('op.tbl_app_permission').where('appid', model.id).promise($);
		var diff = DIFFARR('id', oldpermissions, newpermissions);

		for (let m of diff.add) {
			m.id = UID();
			m.appid = model.id;
			await DATA.insert('op.tbl_app_permission', m).promise($);
		}

		for (let m of diff.upd) {
			m.form.id = undefined;
			await DATA.modify('op.tbl_app_permission', m.form).id(m.db.id).where('appid', model.id).promise($);
		}

		for (let m of diff.rem)
			await DATA.remove('op.tbl_app_permission').id(m).where('appid', model.id).promise($);

		FUNC.clearcache('A' + model.id);
		$.success(model.id);

		// Secrets must not be stored in the audit log
		delete model.reqtoken;
		delete model.restoken;
		$.audit('@(Updated app) ' + model.id, '@(success)');
	}
});

NEWACTION('Apps|remove', {
	name: 'Remove app',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($,model) {
		await DATA.modify('op.tbl_app', { isprocessed: false, isremoved: true, dtremoved: NOW }).id(model.id).error('@(App not found)').where('isremoved=FALSE').promise($);
		FUNC.clearcache('A' + model.id);
		$.success(model.id);
		$.audit('@(Removed app) ' + model.id, '@(success)');
	}
});

NEWACTION('Apps|download', {
	name: 'Download meta',
	route: '+API /setup/',
	query: '*url:URL',
	action: function($) {
		RESTBuilder.GET($.query.url).callback($);
	}
});