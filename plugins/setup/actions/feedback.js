NEWACTION('Feedback|list', {
	name: 'Feedback list',
	route: '+API /setup/',
	action: function($) {
		DATA.list('op.tbl_feedback').autoquery($.query, 'id:UID,account,email,ua,ip,app,updatedby,iscomplete:Boolean,rating:Number,dtcreated:Date,dtupdated:Date', 'dtcreated_desc', 100).callback($);
	}
});

NEWACTION('Feedback|read', {
	name: 'Read feedback',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($, model) {
		DATA.read('op.tbl_feedback').id(model.id).error('@(Feedback not found)').callback($);
	}
});

NEWACTION('Feedback|update', {
	name: 'Update feedback',
	route: '+API /setup/',
	input: '*id:UID, iscomplete:Boolean',
	action: async function($, model) {
		model.updatedby = $.user.name;
		model.dtupdated = NOW;
		DATA.modify('op.tbl_feedback', model).id(model.id).error('@(Feedback not found)').callback($.done());
		$.audit('@(Updated feedback) ' + model.id, '@(success)');
	}
});

NEWACTION('Feedback|remove', {
	name: 'Remove feedback',
	route: '+API /setup/',
	input: '*id:UID',
	action: async function($, model) {
		DATA.remove('op.tbl_feedback').id(model.id).error('@(Feedback not found)').callback($.done());
		$.audit('@(Removed feedback) ' + model.id, '@(success)');
	}
});