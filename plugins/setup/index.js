exports.install = function() {
	ROUTE('+GET /setup/', setup);
};

ON('ready', function() {
	COMPONENTATOR('uisetup', 'exec,intranetcss,navlayout,importer,page,box,input,datagrid,loading,approve,notify,errorhandler,aselected,localize,locale,validate,directory,iconpicker,colorpalette,edit,viewbox,preview,choose,selection,colorselector,menu,clipboard,miniform,message,datepicker,uibuilder,prompt,uistudio,statbox,timechart,sharechart,rankchart', true);
});

function setup($) {

	var plugins = [];

	for (var key in PLUGINS) {
		var item = PLUGINS[key];
		if (item.type == 'setup' && ($.user.sa || !item.visible || item.visible($.user))) {
			var obj = {};
			obj.id = item.id;
			obj.url = '/{0}/'.format(item.id);
			obj.sortindex = item.position;
			obj.name = TRANSLATE($.user.language || '', item.name);
			obj.icon = item.icon;
			obj.color = item.color;
			obj.type = item.type;
			obj.import = item.import;
			obj.hidden = item.hidden;
			plugins.push(obj);
		}
	}

	plugins.quicksort('position');
	$.view('#setup/index', plugins);
}