
        // 使用 Fetch API 调用接口
        const apiUrl = 'https://api.bugpk.com/api/music';
        let currentMethod = 'GET';
        
        // 设置请求方法
        function setMethod(method) {
            currentMethod = method;
            // 更新按钮状态
            document.querySelectorAll('.method-btn').forEach(btn => btn.classList.remove('active'));
            event.target.classList.add('active');
        }
        
        // 添加参数行
        function addParam() {
            const paramsSection = document.querySelector('.params-section');
            const newParam = document.createElement('div');
            newParam.className = 'param-item';
            newParam.innerHTML = `
                <input type="text" class="param-key" placeholder="参数名">
                <input type="text" class="param-value" placeholder="参数值">
            `;
            paramsSection.insertBefore(newParam, paramsSection.lastElementChild);
        }
        
        // 获取所有参数
        function getParams() {
            const params = {};
            const paramItems = document.querySelectorAll('.param-item');
            paramItems.forEach(item => {
                const key = item.querySelector('.param-key').value.trim();
                const value = item.querySelector('.param-value').value.trim();
                if (key) {
                    params[key] = value;
                }
            });
            // 添加搜索关键词到参数
            const searchInput = document.getElementById('search-input').value.trim();
            if (searchInput) {
                params.keyword = searchInput;
            }
            return params;
        }
        
        // GET 请求
        async function getRequest() {
            try {
                const params = getParams();
                const queryParams = new URLSearchParams(params).toString();
                const url = `${apiUrl}?${queryParams}`;
                
                const response = await fetch(url, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                });
                
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                
                const data = await response.json();
                console.log('响应数据:', data);
                return data;
            } catch (error) {
                console.error('请求失败:', error);
                throw error;
            }
        }
        
        // POST 请求
        async function postRequest() {
            try {
                const params = getParams();
                const response = await fetch(apiUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(params),
                });
                
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                
                const data = await response.json();
                console.log('响应数据:', data);
                return data;
            } catch (error) {
                console.error('请求失败:', error);
                throw error;
            }
        }
        
        // 音乐解析主函数
        async function parseMusic() {
            const resultDiv = document.getElementById('result');
            resultDiv.innerHTML = '<div class="loading">正在解析...请稍候</div>';
            
            try {
                let data;
                if (currentMethod === 'GET') {
                    data = await getRequest();
                } else if (currentMethod === 'POST') {
                    data = await postRequest();
                }
                
                // 格式化响应数据
                const formattedData = JSON.stringify(data, null, 2);
                resultDiv.className = 'result';
                resultDiv.textContent = formattedData;
            } catch (error) {
                resultDiv.className = 'result error';
                resultDiv.textContent = `解析失败: ${error.message}`;
            }
        }
    