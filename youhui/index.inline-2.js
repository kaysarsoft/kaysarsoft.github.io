
	var userAgent = navigator.userAgent;
		  if (/miniProgram/i.test(userAgent) && /micromessenger/i.test(userAgent)) {
	        document.write('<script type="text/javascript" src="https://res.wx.qq.com/open/js/jweixin-1.4.0.js"><\/script>');
	      }
		  if (!/miniProgram/i.test(userAgent) && !/micromessenger/i.test(userAgent)) {
			document.write('<script type="text/javascript" src="https://ssl.captcha.qq.com/TCaptcha.js"><\/script>');
		  }
