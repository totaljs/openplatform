NEWACTION('Settings|read', {
	name: 'Read settings',
	route: '+API /setup/',
	action: async function($) {
		var items = await DATA.find('op.cl_config').fields('id,value,type').in('id', 'icon,name,url,mail_smtp,mail_smtp_options,language,mail_from,$tms,secret_tms,allow_token,token,newtab,sync,sync_token,color'.split(',')).promise($);
		var model = {};

		for (var m of items) {
			var value = m.value;
			switch (m.type) {
				case 'boolean':
					value = value == 'true';
					break;
				case 'number':
					value = value.parseFloat();
					break;
				case 'date':
					value = value.parseDate();
					break;
			}
			model[m.id] = value;
		}

		$.callback(model);
	}
});

NEWACTION('Settings|save', {
	name: 'Save settings',
	route: '+API /setup/',
	input: 'name:String, url:URL, color:Color, language:Lower, mail_smtp:String, mail_smtp_options:JSON, mail_from:Email, icon:String, $tms:Boolean, secret_tms:String, allow_token:Boolean, token:String, newtab:Boolean, sync:Boolean, sync_token:String',
	action: async function($, model) {

		// 2FA needs the mail server
		if (!model.mail_smtp || !model.mail_from) {
			var is = await DATA.check('op.tbl_user').where('is2fa=TRUE AND isremoved=FALSE').promise($);
			if (is) {
				$.invalid('@(The mail server is required because some accounts use two-factor authentication)');
				return;
			}
		}

		// Empty options would break loading of the configuration
		if (!model.mail_smtp_options)
			model.mail_smtp_options = '{}';

		for (var key in model)
			await DATA.modify('op.cl_config', { value: model[key] }).id(key).promise();

		if (CONF.url !== model.url) {
			await DATA.query('UPDATE op.tbl_user_app SET notify=NULL, notifytoken=NULL WHERE notify IS NOT NULL OR notifytoken IS NOT NULL');
			await DATA.query('DELETE FROM op.tbl_app_session');
		}

		MAIN.reconfigure();
		$.success();

		// Secrets must not be stored in the audit log
		delete model.mail_smtp_options;
		delete model.secret_tms;
		delete model.sync_token;
		$.audit('@(Settings saved)', '@(success)');
	}
});

NEWACTION('Settings|test', {
	name: 'Test SMTP settings',
	route: '+API /setup/',
	input: '*mail_smtp, mail_smtp_options:JSON, mail_from:Email',
	action: async function($, model) {
		var options = (model.mail_smtp_options || '').parseJSON() || {};
		options.server = model.mail_smtp;
		Mail.try(options, $.done(true));
	}
});

NEWACTION('Settings|resources', {
	name: 'Loads list of resources',
	route: '+API /setup/',
	action: function($) {
		$.callback(Object.keys(Total.resources));
	}
});