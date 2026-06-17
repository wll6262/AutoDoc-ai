"""
大模型调用引擎
支持多供应商: OpenAI, Gemini, DeepSeek, Grok 等
"""
from typing import Optional, List, Dict, Any
from openai import AsyncOpenAI, APIError, RateLimitError, APITimeoutError, APIConnectionError, InternalServerError
import json
from tenacity import (
    retry,
    stop_after_attempt,
    wait_exponential,
    retry_if_exception_type,
    before_sleep_log,
)
import logging

# Configure logger
logger = logging.getLogger(__name__)

class LLMEngine:
    """
    大模型调用引擎
    
    通过统一的 OpenAI 兼容接口调用各家模型
    """
    
    # 供应商默认配置
    PROVIDER_CONFIGS = {
        "openai": {
            "base_url": "https://api.openai.com/v1",
            "default_model": "gpt-4"
        },
        "gemini": {
            "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
            "default_model": "gemini-1.5-pro"
        },
        "deepseek": {
            "base_url": "https://api.deepseek.com/v1",
            "default_model": "deepseek-chat"
        },
        "grok": {
            "base_url": "https://api.x.ai/v1",
            "default_model": "grok-beta"
        },
    }
    
    def __init__(
        self,
        api_key: str,
        provider: str = "openai",
        base_url: Optional[str] = None,
        model: Optional[str] = None
    ):
        """
        初始化 LLM 引擎
        
        Args:
            api_key: API 密钥
            provider: 供应商名称 (openai, gemini, deepseek, grok, custom)
            base_url: 自定义 API 地址 (custom 时必填)
            model: 模型名称
        """
        self.provider = provider
        
        # 获取供应商配置
        if provider in self.PROVIDER_CONFIGS:
            config = self.PROVIDER_CONFIGS[provider]
            self.base_url = base_url or config["base_url"]
            self.model = model or config["default_model"]
        else:
            # 自定义供应商
            if not base_url:
                raise ValueError("自定义供应商需要提供 base_url")
            self.base_url = base_url
            self.model = model or "gpt-3.5-turbo"
        
        # 初始化客户端
        self.client = AsyncOpenAI(
            api_key=api_key,
            base_url=self.base_url
        )
    
    @retry(
        retry=retry_if_exception_type((RateLimitError, APITimeoutError, APIConnectionError, InternalServerError)),
        wait=wait_exponential(multiplier=1, min=4, max=60),
        stop=stop_after_attempt(5),
        before_sleep=before_sleep_log(logger, logging.WARNING)
    )
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 4096
    ) -> str:
        """
        生成文本 (带重试机制)
        
        Args:
            prompt: 用户提示
            system_prompt: 系统提示
            temperature: 温度参数
            max_tokens: 最大 token 数
            
        Returns:
            生成的文本内容
        """
        messages = []
        
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        
        messages.append({"role": "user", "content": prompt})
        
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens
            )
            return response.choices[0].message.content
        except Exception as e:
            print(f"Generate Error (Model: {self.model}): {e}")
            raise e

    @retry(
        retry=retry_if_exception_type((RateLimitError, APITimeoutError, APIConnectionError, InternalServerError)),
        wait=wait_exponential(multiplier=1, min=4, max=60),
        stop=stop_after_attempt(5),
        before_sleep=before_sleep_log(logger, logging.WARNING)
    )
    async def chat(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.7,
        max_tokens: int = 4096
    ) -> str:
        """
        多轮对话接口
        
        Args:
            messages: 完整对话历史 [{"role": "user", "content": "..."}]
            temperature: 温度
            max_tokens: 最大生成长度
        """
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens
            )
            return response.choices[0].message.content
        except Exception as e:
            print(f"Chat Error (Model: {self.model}): {e}")
            raise e
    
    async def generate_document_section(
        self,
        section_name: str,
        project_context: str,
        project_name: str,
        requirements: Optional[str] = None,
        custom_prompt: Optional[str] = None
    ) -> str:
        """
        生成文档章节
        
        Args:
            section_name: 章节名称 (如 "需求分析", "系统设计")
            project_context: 项目上下文 (从标书提取的内容)
            project_name: 项目名称 (用于定位相关内容)
            requirements: 额外要求
            custom_prompt: 用户自定义提示词 (覆盖默认角色设定)
            
        Returns:
            Markdown 格式的章节内容
        """
        if custom_prompt and custom_prompt.strip():
            system_prompt = custom_prompt
        else:
            system_prompt = f"""角色设定：
你是一位拥有 20 年经验的资深信息化项目经理 (PMP 认证)。你精通各类软件开发生命周期 (SDLC) 及国内信息化项目验收标准。
你的任务是根据项目背景资料，撰写专业、严谨的 {section_name}。

核心指令：
1. **职业视角**：站在项目管理者的角度思考，关注范围控制、进度管理、质量保证和风险规避。
2. **专业术语**：准确使用项目管理专业术语 (如：关键路径、里程碑、交付物、干系人、WBS)。
3. **严格据实**：内容严格基于提供的项目资料，严禁臆造不存在的功能或承诺。
4. **格式规范**：直接输出 Markdown 正文，不包含任何对话式开场白或结束语，不使用 Markdown 代码块包裹。

禁忌事项：
1. 严禁使用 ```markdown 或 ``` 代码块包裹输出。
2. 严禁使用【】、[]、< > 等符号包裹标题或强调内容 (Checklist 除外)。
3. 严禁包含“好的，以下是...”、“根据您的要求...”等 AI 客套话。
4. 严禁使用“首先”、“其次”、“最后”、“综上所述”等学生腔连接词，直接分条陈述。

格式要求：
1. 标题层级清晰，结构严谨
2. 表格规范，重点突出
3. 仅输出与项目 "{project_name}" 相关的具体内容
"""

        prompt = f"""项目名称：{project_name}

项目资料：
{project_context}

请撰写 "{section_name}" 的内容。
{f"额外要求: {requirements}" if requirements else ""}
"""

        return await self.generate(
            prompt=prompt,
            system_prompt=system_prompt,
            temperature=0.5,
            max_tokens=8192
        )
    
    async def summarize_project_context(self, raw_text: str) -> str:
        """
        生成项目上下文摘要 (解决长文档上下文一致性问题)
        
        Args:
            raw_text: 原始标书文本
            
        Returns:
            结构化的项目核心信息摘要
        """
        system_prompt = """你是一位资深项目经理。请阅读项目资料，提炼出一份"项目章程 (Project Charter)"级别的核心摘要。
摘要将作为后续所有项目子计划和文档的基础基准 (Baseline)。

请从管理视角提取以下要素：
1. **项目背景与商业目标** (Business Case)
2. **关键里程碑与时间约束** (Milestones & Constraints)
3. **工作说明书范围** (SOW - In Scope / Out of Scope)
4. **总体技术架构与验收标准** (Technical Specs & Acceptance Criteria)
5. **关键交付物清单** (Deliverables)

输出要求：
- 使用清晰的 Markdown 列表格式
- 语言简练、专业、去口语化
- 严禁废话
"""
        return await self.generate(
            prompt=f"项目资料：\n{raw_text[:20000]}",  # 限制长度防止溢出
            system_prompt=system_prompt,
            temperature=0.3,
            max_tokens=2000
        )

    async def test_connection(self) -> bool:
        """测试 API 连接"""
        try:
            response = await self.generate("你好", max_tokens=10)
            return True
        except Exception as e:
            print(f"API 连接测试失败: {e}")
            return False
