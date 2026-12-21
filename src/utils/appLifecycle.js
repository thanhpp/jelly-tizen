/* global tizen */

// The page can't start itself again, so the app's background service opens the app once this
// instance has closed. Without that service a reload stands in.
export const relaunchApp = () => {
	const reload = () => window.location.reload();
	if (typeof tizen !== 'undefined') {
		try {
			const app = tizen.application.getCurrentApplication();
			tizen.application.launchAppControl(
				new tizen.ApplicationControl('http://tizen.org/appcontrol/operation/pick', null, 'image/jpeg', null,
					[new tizen.ApplicationControlData('Relaunch', ['1'])]),
				app.appInfo.packageId + '.service',
				() => app.exit(),
				reload
			);
			return;
		} catch (e) {
			// Tizen 2.4 builds have no service
		}
	}
	reload();
};

export const exitApp = () => {
	if (typeof tizen !== 'undefined') {
		tizen.application.getCurrentApplication().exit();
		return;
	}
	window.close();
};
