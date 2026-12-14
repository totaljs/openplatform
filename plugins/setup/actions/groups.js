NEWSCHEMA('@Group', '*name,color:Color,icon:Icon,reference,permissions:[String]');

NEWACTION('Groups|list', {
	name: 'List of groups',
	route: '+API /setup/',
	action: function($) {
		DATA.find('op.view_group').autoquery($.query, 'id:UID,name,color,icon,users:Number,dtcreated:Date,dtupdated:Date', 'dtcreated_desc', 100).callback($);
	}
});

NEWACTION('Groups|read', {
	name: 'Read group',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($, model) {

		var data = await DATA.read('op.tbl_group').id(model.id).error('@(Group not found)').promise($);
		var permissions = await DATA.find('op.tbl_group_permission').fields('permissionid,appid').where('groupid', data.id).promise($);
		data.permissions = [];

		for (let m of permissions)
			data.permissions.push(m.permissionid || ('_' + m.appid));

		$.callback(data);
	}
});

NEWACTION('Groups|create', {
	name: 'Create group',
	route: '+API /setup/',
	input: '@Group',
	action: async function($, model) {

		var permissions = model.permissions || EMPTYARRAY;
		model.permissions = undefined;
		model.id = UID();
		model.dtcreated = NOW;

		await DATA.insert('op.tbl_group', model).promise($);

		var apps = [];

		for (let m of permissions) {
			if (m[0] === '_')
				apps.push(m.substring(1));
		}

		for (let m of apps)
			permissions.splice(permissions.indexOf('_' + m), 1);

		var apermissions = await DATA.find('op.tbl_app_permission').fields('id,appid').in('id', permissions).promise($);

		for (let m of apermissions) {
			if (apps.includes(m.appid)) {
				m.permissionid = m.id;
				m.id = model.id + m.id;
				m.groupid = model.id;
				await DATA.insert('op.tbl_group_permission', m).promise($);
			}
		}

		// Permission for opening app
		for (let m of apps) {
			let tmp ={};
			tmp.id = UID();
			tmp.appid = m;
			tmp.groupid = model.id;
			await DATA.insert('op.tbl_group_permission', tmp).promise($);
		}

		$.success(model.id);
		$.audit('@(Created group) ' + model.id, '@(success)');

	}
});

NEWACTION('Groups|update', {
	name: 'Update group',
	route: '+API /setup/',
	input: '*id:UID,@Group',
	action: async function($, model) {

		var permissions = model.permissions || EMPTYARRAY;

		model.permissions = undefined;
		model.dtupdated = NOW;
		model.isprocessed = false;

		var apps = [];

		for (let m of permissions) {
			if (m[0] === '_')
				apps.push(m.substring(1));
		}

		for (let m of apps)
			permissions.splice(permissions.indexOf('_' + m), 1);

		await DATA.modify('op.tbl_group', model).id(model.id).error('@(Group not found)').promise($);
		await DATA.remove('op.tbl_group_permission').where('groupid', model.id).promise($);

		var apermissions = await DATA.find('op.tbl_app_permission').fields('id,appid').in('id', permissions).promise($);
		var aapps = await DATA.find('op.tbl_app').fields('id').in('id', apps).promise($);

		apps = [];
		for (var m of aapps)
			apps.push(m.id);

		for (let m of apermissions) {
			if (apps.includes(m.appid)) {
				m.permissionid = m.id;
				m.id = model.id + m.id;
				m.groupid = model.id;
				await DATA.insert('op.tbl_group_permission', m).promise($);
			}
		}

		// Permission for opening app
		for (let m of apps) {
			let tmp = {};
			tmp.id = UID();
			tmp.appid = m;
			tmp.groupid = model.id;
			await DATA.insert('op.tbl_group_permission', tmp).promise($);
		}

		FUNC.clearcache('G' + model.id);
		$.success(model.id);
		$.audit('@(Updated group) ' + model.id, '@(success)');
	}
});

NEWACTION('Groups|remove', {
	name: 'Remove group',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($, model) {
		await DATA.remove('op.tbl_group').id(model.id).error('@(Group not found)').promise($);
		FUNC.clearcache('G' + model.id);
		$.success(model.id);
		$.audit('@(Removed group) ' + model.id, '@(success)');
	}
});

NEWACTION('Groups|apps', {
	name: 'Read all apps with permissions',
	route: '+API /setup/',
	action: async function($) {

		var items = await DATA.find('op.tbl_app').fields('id,name,icon,color').where('isremoved=FALSE').sort('name').promise($);
		var permissions = await DATA.find('op.tbl_app_permission').fields('id,appid,name').promise($);

		for (var item of items)
			item.permissions = permissions.findAll('appid', item.id);

		$.callback(items);
	}
});
