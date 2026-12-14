NEWACTION('Login', {
	name: 'Sign in',
	input: '*email:Email, *password, code',
	publish: 'email',
	action: async function($, model) {

		if (BLOCKED($, 10, '10 minutes')) {
			$.invalid('@(Too many attempts, try again later)');
			return;
		}

		$.publish(model);

		let profile = await DATA.read('op.tbl_user').fields('id,name,reference,email,isdisabled,isinactive,isconfirmed,is2fa,dtcode,code').where('email', model.email).where('password', model.password.sha256(CONF.salt)).where('isremoved=FALSE').error('@(Invalid credentials)').promise($);

		if (!profile.isconfirmed) {
			$.invalid('@(Account is not confirmed)');
			return;
		}

		if (profile.isdisabled) {
			$.invalid('@(Account is disabled)');
			return;
		}

		if (profile.isinactive) {
			$.invalid('@(Account is inactive)');
			return;
		}

		if (profile.is2fa) {

			if (!CONF.ismail) {
				$.invalid('@(The verification code cannot be sent because the mail server is not configured. Contact your administrator.)');
				return;
			}

			if (model.code) {

				// Limit per account
				if (BLOCKED('2fa_' + profile.id, 5, '10 minutes')) {
					$.invalid('@(Too many attempts, try again later)');
					return;
				}

				if (!profile.code || model.code.trim() !== profile.code) {
					$.invalid('@(Invalid two-factor authentication code.)');
					return;
				}

				if (!profile.dtcode || profile.dtcode.add('10 minutes') < NOW) {
					$.invalid('@(The two-factor authentication code has expired.)');
					return;
				}

				await DATA.modify('op.tbl_user', { code: null, dtcode: null }).id(profile.id).where('code', profile.code).error('@(Invalid two-factor authentication code.)').promise($);
				BLOCKED('2fa_' + profile.id, -1);

			} else {

				if (BLOCKED('2fasend_' + profile.id, 5, '10 minutes')) {
					$.invalid('@(Too many attempts, try again later)');
					return;
				}

				let code = Total.Crypto.randomInt(100000, 1000000).toString();
				let data = { code: code, dtcode: NOW };
				await DATA.modify('op.tbl_user', data).id(profile.id).promise($);

				MAIL(profile.email, '@(2FA code)', 'mail/2fa', data, function(err) {
					if (err)
						$.invalid('@(The verification code could not be sent, try again later)');
					else
						$.success('code');
				}, profile.language || CONF.language || '');
				return;
			}
		}

		BLOCKED($, -1);
		BLOCKED('2fasend_' + profile.id, -1);
		MAIN.auth.login($, profile.id, $.done());
	}
});

NEWACTION('Login|reset', {
	name: 'Reset password',
	input: '*email:Email',
	publish: true,
	action: async function($, model) {

		if (BLOCKED('reset_' + $.ip, 10, '10 minutes')) {
			$.invalid('@(Too many attempts, try again later)');
			return;
		}

		$.publish(model);

		var profile = await DATA.read('op.tbl_user').fields('id,language,name,isdisabled,isinactive').where('email', model.email).where('isremoved=FALSE').error('@(Account not found)').promise($);

		if (profile.isdisabled) {
			$.invalid('@(Account is disabled)');
			return;
		}

		if (profile.isinactive) {
			$.invalid('@(Account is inactive)');
			return;
		}

		var data = {};

		data.token = FUNC.checksum(GUID(30));
		data.dttoken = NOW.add('1 hour');
		data.isreset = true;

		await DATA.modify('op.tbl_user', data).id(profile.id).promise($);

		profile.token = data.token;
		profile.color = CONF.color;

		CONF.ismail && MAIL(model.email, '@(Reset password)', 'mail/reset', profile, NOOP, profile.language || CONF.language || '');
		$.success();
	}
});

NEWACTION('Login|create', {
	name: 'Create account',
	input: '*name:String, *email:Email, *password',
	publish: 'id,name,email,dtcreated:Date',
	action: async function($, model) {

		await DATA.check('op.tbl_user').where('email', model.email).where('isremoved=FALSE').error('@(E-mail address is already used)', true).promise($);

		model.id = UID();
		model.dtcreated = NOW;
		model.password = model.password.sha256(CONF.salt);
		model.token = FUNC.checksum(GUID(30));
		model.dttoken = NOW.add('7 days');
		model.color = CONF.color;
		model.sounds = true;
		model.notifications = true;

		await DATA.insert('op.tbl_user', model).promise($);
		$.publish(model);

		CONF.ismail && MAIL(model.email, '@(Welcome)', 'mail/welcome', model, NOOP, model.language || CONF.language || '');
		$.success();
	}
});