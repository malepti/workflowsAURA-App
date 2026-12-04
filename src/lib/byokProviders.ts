import { AIProvider } from '../types';

export interface ByokProviderMeta {
  id: AIProvider;
  name: string;
  label: string;
  modelsHint: string;
  placeholder: string;
  defaultBaseUrl: string;
  docsUrl: string;
  requiresBaseUrl?: boolean;
}

export const BYOK_PROVIDER_LIST: ByokProviderMeta[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    label: 'OpenAI (GPT-4o, GPT-4.1, o3-mini)',
    modelsHint: 'GPT-4o, GPT-4.1, o3-mini',
    placeholder: 'sk-proj-...',
    defaultBaseUrl: 'https://api.openai.com/v1',
    docsUrl: 'https://platform.openai.com/api-keys'
  },
  {
    id: 'google',
    name: 'Google Gemini',
    label: 'Google Gemini (Gemini 2.5 Flash, Pro)',
    modelsHint: 'Gemini 2.5 Flash, Gemini 2.5 Pro',
    placeholder: 'AIzaSy...',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    docsUrl: 'https://aistudio.google.com/apikey'
  },
  {
    id: 'anthropic',
    name: 'Anthropic (Claude)',
    label: 'Anthropic Claude (Claude 3.7 Sonnet, 3.5 Haiku)',
    modelsHint: 'Claude 3.7 Sonnet, Claude 3.5 Haiku',
    placeholder: 'sk-ant-api03-...',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    docsUrl: 'https://console.anthropic.com/settings/keys'
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    label: 'Hugging Face (Qwen, Llama 3.3, DeepSeek via Router)',
    modelsHint: 'Qwen 2.5 72B, Llama 3.3 70B, DeepSeek R1',
    placeholder: 'hf_...',
    defaultBaseUrl: 'https://router.huggingface.co/v1',
    docsUrl: 'https://huggingface.co/settings/tokens'
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    label: 'xAI Grok (Grok 3, Grok 3 Mini)',
    modelsHint: 'Grok 3, Grok 3 Mini, Grok 2',
    placeholder: 'xai-...',
    defaultBaseUrl: 'https://api.x.ai/v1',
    docsUrl: 'https://console.x.ai'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    label: 'DeepSeek (DeepSeek V3 Chat, R1 Reasoner)',
    modelsHint: 'DeepSeek V3, DeepSeek R1',
    placeholder: 'sk-...',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    docsUrl: 'https://platform.deepseek.com/api_keys'
  },
  {
    id: 'groq',
    name: 'Groq',
    label: 'Groq (Ultra-Fast Llama 3.3, Mixtral)',
    modelsHint: 'Llama 3.3 70B LPU, Mixtral',
    placeholder: 'gsk_...',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    docsUrl: 'https://console.groq.com/keys'
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    label: 'OpenRouter (200+ Unified Models)',
    modelsHint: 'Auto Router, Claude, GPT, DeepSeek, Gemini',
    placeholder: 'sk-or-v1-...',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    docsUrl: 'https://openrouter.ai/workspaces/default/keys'
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    label: 'Mistral AI (Mistral Large, Codestral)',
    modelsHint: 'Mistral Large 2, Codestral, Mistral Nemo',
    placeholder: '...',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    docsUrl: 'https://console.mistral.ai/api-keys'
  },
  {
    id: 'together',
    name: 'Together AI',
    label: 'Together AI (Llama 3.3 Turbo, Qwen 2.5)',
    modelsHint: 'Llama 3.3 70B Turbo, Qwen 2.5 72B',
    placeholder: 'tgp_v1_...',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    docsUrl: 'https://api.together.ai/settings/api-keys'
  },
  {
    id: 'cohere',
    name: 'Cohere',
    label: 'Cohere (Command A, Command R+)',
    modelsHint: 'Command A, Command R+',
    placeholder: '...',
    defaultBaseUrl: 'https://api.cohere.com',
    docsUrl: 'https://dashboard.cohere.com/api-keys'
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    label: 'Perplexity (Sonar Pro Web Search AI)',
    modelsHint: 'Sonar Pro, Sonar Reasoning',
    placeholder: 'pplx-...',
    defaultBaseUrl: 'https://api.perplexity.ai',
    docsUrl: 'https://www.perplexity.ai/settings/api'
  },
  {
    id: 'custom',
    name: 'Custom OpenAI-Compatible',
    label: 'Custom OpenAI-Compatible Endpoint (/v1)',
    modelsHint: 'vLLM, LiteLLM, Azure Proxy, Local Server',
    placeholder: 'sk-...',
    defaultBaseUrl: '',
    docsUrl: '',
    requiresBaseUrl: true
  }
];

export const getByokProviderMeta = (providerId: string): ByokProviderMeta => {
  return (
    BYOK_PROVIDER_LIST.find((p) => p.id === providerId) || {
      id: 'custom',
      name: providerId ? providerId.toUpperCase() : 'Custom Provider',
      label: providerId || 'Custom Provider',
      modelsHint: 'OpenAI-Compatible Models',
      placeholder: 'sk-...',
      defaultBaseUrl: '',
      docsUrl: ''
    }
  );
};
