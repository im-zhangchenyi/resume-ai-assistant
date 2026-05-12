// API配置
window.API_CONFIG = {
	AI_MODELS: ['ChatGPT', 'Deepseek'],
	baseUrl: { ChatGPT: 'https://api.openai.com', Deepseek: 'https://api.deepseek.com' }
};

// 当popup页面加载完成时，加载已保存的设置
document.addEventListener('DOMContentLoaded', async () => {
	// 获取所有设置元素
	const apiKeyInput = document.getElementById('apiKey');
	const scoreThresholdInput = document.getElementById('scoreThreshold');
	const autoFavoriteCheckbox = document.getElementById('autoFavorite');
	const autoGreetCheckbox = document.getElementById('autoGreet');
	const autoShareCheckbox = document.getElementById('autoShare');
	const saveButton = document.getElementById('saveSettings');
	const startButton = document.getElementById('startNow');
	const statusDiv = document.getElementById('status');
	const modelSelect = document.getElementById('model');

	// 添加立即开始按钮的点击事件
	startButton.addEventListener('click', () => {
		chrome.tabs.create({ url: 'https://www.zhipin.com/web/chat/search' });
	});

	// 添加错误信息关闭按钮的点击事件
	const closeBtn = document.querySelector('.error-container .close-btn');
	closeBtn.addEventListener('click', () => {
		hideError();
	});

	// API密钥管理相关函数
	// 初始化API密钥和获取积分信息
	async function initApiKey() {
		const result = await new Promise((resolve) => {
			chrome.storage.sync.get(['apiKey'], resolve);
		});

		const defaultApiKey = '';
		const apiKey = result.apiKey || defaultApiKey;

		// 确保设置了环境和默认API密钥
		await new Promise((resolve) => {
			chrome.storage.sync.set(
				{
					apiKey: apiKey // 保存API密钥（如果是默认值也保存）
				},
				resolve
			);
		});

		// 设置输入框值
		apiKeyInput.value = apiKey;

		return { apiKey };
	}

	// 初始化设置
	async function initSettings() {
		const result = await new Promise((resolve) => {
			chrome.storage.sync.get(
				['scoreThreshold', 'autoFavorite', 'autoGreet', 'model', 'autoShare', 'allowedModels'],
				resolve
			);
		});

		// 从local storage获取模板配置
		const templateResult = await new Promise((resolve) => {
			chrome.storage.local.get(['promptTemplates', 'selectedPromptIndex'], resolve);
		});

		// 设置默认值并保存到存储
		const defaultSettings = {
			scoreThreshold: result.scoreThreshold || 80,
			autoFavorite: result.autoFavorite !== undefined ? result.autoFavorite : true,
			autoGreet: result.autoGreet !== undefined ? result.autoGreet : false,
			autoShare: result.autoShare !== undefined ? result.autoShare : false,
			model: window.API_CONFIG.AI_MODELS[0],
			allowedModels: window.API_CONFIG.AI_MODELS
		};

		// 保存基本设置到sync storage
		await new Promise((resolve) => {
			chrome.storage.sync.set(defaultSettings, resolve);
		});

		// 保存模板设置到local storage
		const defaultTemplateSettings = {
			promptTemplates: templateResult.promptTemplates || [
				{
					name: '默认模板',
					content:
						'请根据以下标准评估这份简历（默认0分）：' +
						'\n\n基础分（60分）：' +
						'\n1. 工作经历中有ToB公司经验（+20分）' +
						'\n2. 简历中提到AI相关技能或经验（+10分）' +
						'\n3. 有独立文案、视频剪辑制作能力或相关工具使用经验（+10分）' +
						'\n4. 有线上、线下活动运营经验（+10分）' +
						'\n5. 有大型互联网公司工作经验（+10分）' +
						'\n\n加分项（最多40分）：' +
						'\n1. 学历为本科及以上（+15分）' +
						'\n2. 最近5年工作稳定性：' +
						'\n   - 3家以内公司（+10分）' +
						'\n   - 3-5家公司（+5分）' +
						'\n   - 5家以上公司（-5分）' +
						'\n3. 有相关行业经验（+15分）：' +
						'\n   - 网络安全/信息安全行业' +
						'\n   - 企业服务行业' +
						'\n   - 人工智能行业' +
						'\n\n请详细说明每项得分原因，并给出改进建议。'
				}
			],
			selectedPromptIndex: templateResult.selectedPromptIndex || 0
		};

		await new Promise((resolve) => {
			chrome.storage.local.set(defaultTemplateSettings, resolve);
		});

		// 更新UI显示
		scoreThresholdInput.value = defaultSettings.scoreThreshold;
		autoFavoriteCheckbox.checked = defaultSettings.autoFavorite;
		autoGreetCheckbox.checked = defaultSettings.autoGreet;
		autoShareCheckbox.checked = defaultSettings.autoShare;

		// 更新模型选择下拉框
		updateModelSelectOptions(defaultSettings.model);

		// 初始化API密钥和积分信息
		await initApiKey();
	}

	// 更新模型选择下拉框
	function updateModelSelectOptions(selectedModel) {
		// 清空当前选项
		modelSelect.innerHTML = '';

		// 添加新选项
		window.API_CONFIG.AI_MODELS.forEach((model) => {
			const option = document.createElement('option');
			option.value = model;
			option.textContent = model;
			modelSelect.appendChild(option);
		});

		// 设置选中的模型
		if (selectedModel && window.API_CONFIG.AI_MODELS.includes(selectedModel)) {
			modelSelect.value = selectedModel;
		} else {
			modelSelect.value = window.API_CONFIG.AI_MODELS[0];
		}
	}

	// 按照正确的顺序初始化
	try {
		// 1. 初始化设置
		await initSettings();
		// 2. 初始化模板
		initializeTemplates();
	} catch (error) {
		console.error('初始化失败:', error);
		showError('初始化设置失败，请刷新页面重试');
	}

	modelSelect.addEventListener('change', async () => {
		const model = modelSelect.value;
		chrome.storage.sync.get(['apiKeyMapper'], (result) => {
			const apiKeyMapper = result.apiKeyMapper || {};
			const apiKey = apiKeyMapper[model];
			document.getElementById('apiKey').value = apiKey || '';
		});
	});

	// 保存设置
	saveButton.addEventListener('click', async () => {
		const settings = {
			model: modelSelect.value,
			apiKey: apiKeyInput.value.trim(),
			scoreThreshold: parseInt(scoreThresholdInput.value, 10),
			autoFavorite: autoFavoriteCheckbox.checked,
			autoGreet: autoGreetCheckbox.checked,
			autoShare: autoShareCheckbox.checked,
			apiKeyMapper: {}
		};

		chrome.storage.sync.get(['apiKeyMapper'], (result) => {
			settings.apiKeyMapper = result.apiKeyMapper || {};
		});
		settings.apiKeyMapper[modelSelect.value] = apiKeyInput.value.trim();

		// 验证输入
		if (!settings.apiKey) {
			showStatus('请输入API密钥', 'error');
			return;
		}

		if (isNaN(settings.scoreThreshold) || settings.scoreThreshold < 0 || settings.scoreThreshold > 100) {
			showStatus('评分阈值必须在0-100之间', 'error');
			return;
		}

		// 保存到Chrome存储
		try {
			await new Promise((resolve, reject) => {
				chrome.storage.sync.set(settings, () => {
					if (chrome.runtime.lastError) {
						reject(chrome.runtime.lastError);
					} else {
						resolve();
					}
				});
			});

			showStatus('设置已保存', 'success');
		} catch (error) {
			showStatus('保存失败：' + error.message, 'error');
		}
	});

	// 显示状态信息
	function showStatus(message, type) {
		statusDiv.textContent = message;
		statusDiv.className = 'status ' + type;
		setTimeout(() => {
			statusDiv.className = 'status';
		}, 3000);
	}

	// 模板管理相关变量
	let promptTemplates = [];
	let selectedTemplateIndex = 0;

	// 初始化模板列表
	function initializeTemplates() {
		chrome.storage.local.get(['promptTemplates', 'selectedPromptIndex'], (result) => {
			promptTemplates = result.promptTemplates || [
				{
					name: '默认模板',
					content:
						'请根据以下标准评估这份简历（默认0分）：' +
						'\n\n基础分（60分）：' +
						'\n1. 工作经历中有ToB公司经验（+20分）' +
						'\n2. 简历中提到AI相关技能或经验（+10分）' +
						'\n3. 有独立文案、视频剪辑制作能力或相关工具使用经验（+10分）' +
						'\n4. 有线上、线下活动运营经验（+10分）' +
						'\n5. 有大型互联网公司工作经验（+10分）' +
						'\n\n加分项（最多40分）：' +
						'\n1. 学历为本科及以上（+15分）' +
						'\n2. 最近5年工作稳定性：' +
						'\n   - 3家以内公司（+10分）' +
						'\n   - 3-5家公司（+5分）' +
						'\n   - 5家以上公司（-5分）' +
						'\n3. 有相关行业经验（+15分）：' +
						'\n   - 网络安全/信息安全行业' +
						'\n   - 企业服务行业' +
						'\n   - 人工智能行业' +
						'\n\n请详细说明每项得分原因，并给出改进建议。'
				}
			];
			selectedTemplateIndex = result.selectedPromptIndex || 0;
			renderTemplateList();
		});
	}

	// 渲染模板列表
	function renderTemplateList() {
		const templateList = document.getElementById('template-list');
		templateList.innerHTML = '';

		promptTemplates.forEach((template, index) => {
			const templateItem = document.createElement('div');
			templateItem.className = `template-item ${index === selectedTemplateIndex ? 'selected' : ''}`;

			templateItem.innerHTML = `
        <div class="template-name">${template.name}</div>
        <div class="template-actions">
          <button class="small-button edit-template">编辑</button>
          <button class="small-button delete delete-template" ${
						promptTemplates.length === 1 ? 'disabled' : ''
					}>删除</button>
        </div>
      `;

			// 点击选择模板
			templateItem.querySelector('.template-name').addEventListener('click', () => {
				const oldIndex = selectedTemplateIndex;
				selectedTemplateIndex = index;
				chrome.storage.local.set({ selectedPromptIndex: index }, () => {
					renderTemplateList();
					showToast(`已切换到模板：${template.name}`);
				});
			});

			// 编辑模板
			templateItem.querySelector('.edit-template').addEventListener('click', () => {
				showTemplateEditor(template, index);
			});

			// 删除模板
			templateItem.querySelector('.delete-template').addEventListener('click', () => {
				if (promptTemplates.length > 1) {
					promptTemplates.splice(index, 1);
					if (selectedTemplateIndex >= index) {
						selectedTemplateIndex = Math.max(0, selectedTemplateIndex - 1);
					}
					saveTemplates();
				}
			});

			templateList.appendChild(templateItem);
		});
	}

	// 显示模板编辑器
	function showTemplateEditor(template = { name: '', content: '' }, editIndex = -1) {
		const editor = document.querySelector('.template-editor');
		const nameInput = document.getElementById('template-name');
		const contentInput = document.getElementById('template-content');

		editor.style.display = 'block';
		nameInput.value = template.name;
		contentInput.value = template.content;

		// 保存模板
		document.getElementById('save-template').onclick = () => {
			const name = nameInput.value.trim();
			const content = contentInput.value.trim();

			if (!name || !content) {
				alert('模板名称和内容不能为空');
				return;
			}

			if (editIndex >= 0) {
				promptTemplates[editIndex] = { name, content };
			} else {
				promptTemplates.push({ name, content });
				selectedTemplateIndex = promptTemplates.length - 1;
			}

			saveTemplates();
			editor.style.display = 'none';
		};

		// 取消编辑
		document.getElementById('cancel-template').onclick = () => {
			editor.style.display = 'none';
		};
	}

	// 保存模板到存储
	function saveTemplates() {
		chrome.storage.local.set(
			{
				promptTemplates,
				selectedPromptIndex: selectedTemplateIndex
			},
			() => {
				if (chrome.runtime.lastError) {
					console.error('保存模板失败:', chrome.runtime.lastError);
					showError('保存模板失败，请重试');
				} else {
					console.log('模板保存成功');
					renderTemplateList();
				}
			}
		);
	}

	// 添加新模板按钮事件
	document.getElementById('add-template').addEventListener('click', () => {
		showTemplateEditor();
	});
});

// 显示错误信息
function showError(message) {
	console.log('显示错误信息:', message);
	const errorContainer = document.getElementById('errorContainer');
	const errorMessage = document.getElementById('errorMessage');

	if (!errorContainer || !errorMessage) {
		console.error('错误信息容器不存在:', {
			errorContainer: !!errorContainer,
			errorMessage: !!errorMessage
		});
		return;
	}

	errorMessage.textContent = message;
	errorContainer.classList.add('show');
}

// 隐藏错误信息
function hideError() {
	console.log('隐藏错误信息');
	const errorContainer = document.getElementById('errorContainer');
	const errorMessage = document.getElementById('errorMessage');

	if (!errorContainer || !errorMessage) {
		console.error('错误信息容器不存在:', {
			errorContainer: !!errorContainer,
			errorMessage: !!errorMessage
		});
		return;
	}

	errorContainer.classList.remove('show');
	errorMessage.textContent = '';
}

// 显示提示消息
function showToast(message) {
	const toast = document.createElement('div');
	toast.className = 'toast-message';
	toast.textContent = message;
	document.body.appendChild(toast);

	// 淡入效果
	setTimeout(() => {
		toast.classList.add('show');
	}, 10);

	// 2秒后淡出并移除
	setTimeout(() => {
		toast.classList.remove('show');
		setTimeout(() => {
			document.body.removeChild(toast);
		}, 300);
	}, 2000);
}
