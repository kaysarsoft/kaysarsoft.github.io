
        function mobilePcRedirect() {
		var sUserAgent= navigator.userAgent.toLowerCase();
		var bIsIpad= sUserAgent.match(/ipad/i) == "ipad";
		var bIsIphoneOs= sUserAgent.match(/iphone os/i) == "iphone os";
		var bIsMidp= sUserAgent.match(/midp/i) == "midp";
		var bIsUc7= sUserAgent.match(/rv:1.2.3.4/i) == "rv:1.2.3.4";
		var bIsUc= sUserAgent.match(/ucweb/i) == "ucweb";
		var bIsAndroid= sUserAgent.match(/android/i) == "android";
		var bIsCE= sUserAgent.match(/windows ce/i) == "windows ce";
		var bIsWM= sUserAgent.match(/windows mobile/i) == "windows mobile";
		if (bIsIpad || bIsIphoneOs || bIsMidp || bIsUc7 || bIsUc || bIsAndroid || bIsCE || bIsWM) {
			window.location.href= 'https://ai.m.taobao.com/index.html?pid=mm_1225940134_1835850347_110640700311&union_lens=lensId%3APUB%401693214631%4021509a34_0b8d_18a3b74e81f_1533%4001';
		} else {
			window.location= 'https://ai.taobao.com?pid=mm_1225940134_1835850347_110640700311&union_lens=lensId%3APUB%401693268709%4021329e69_0b86_18a3eae0e8e_1498%4001';
		}
	};
 
	mobilePcRedirect();

    