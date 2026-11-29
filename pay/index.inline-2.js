
	function audioAutoPlay(id){
	        var audio = document.getElementById(id);
	        var play = function(){
	            audio.play();
	           
												            
			document.removeEventListener("touchstart",play, false);
	 };
	        audio.play();
	        audio.pause(); 
	        document.addEventListener("touchstart",play, false);
	}
	
	function completeFun(){
		musicStar.pause();
		musicStar.play();
	}
