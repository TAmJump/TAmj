fetch("https://voice-api.115en.com/api/status").then(function(r){return r.json()}).then(function(j){if(j.open)document.getElementById("rstat").textContent="受付中"}).catch(function(){});
