import { auth } from '@/auth';
import { createOpenAI } from '@ai-sdk/openai';
import { streamText } from 'ai';

// Initialize OpenAI client pointing to Groq's API
const groq = createOpenAI({
  baseURL: 'https://api.groq.com/openai/v1',
  apiKey: process.env.GROQ_API_KEY || 'dummy_key',
});

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return new Response('Unauthorized', { status: 401 });
    }

    const { prompt, context } = await req.json();

    const systemPrompt = `You are a helpful AI writing assistant integrated into a document editor.
You are helping the user write or edit their document. 
Return ONLY the suggested text, without pleasantries, explanations, or quotes.
Here is the current context of the document (or the selected text):
"""
${context || 'No context provided.'}
"""`;

    const result = streamText({
      model: groq('llama3-8b-8192'),
      system: systemPrompt,
      prompt: prompt,
    });

    return result.toTextStreamResponse();
  } catch (error) {
    console.error('AI Assist error:', error);
    return new Response('Internal Server Error', { status: 500 });
  }
}
