"""Private worker. Only the TypeScript parent renders public observations."""
import asyncio
import json
import sys
import warnings
from importlib.metadata import version


def restrict(event, args):
    if event == 'socket.connect' and args[1] != ('127.0.0.1', port):
        raise RuntimeError('Non-fixture connection')
    if event == 'socket.getaddrinfo' and args[0] != '127.0.0.1':
        raise RuntimeError('Non-fixture host')


port = int(sys.argv[1])

from openai import AsyncOpenAI, DefaultAsyncHttpxClient
from pydantic_ai.exceptions import UnexpectedModelBehavior
from pydantic_ai.messages import ModelRequest, UserPromptPart
from pydantic_ai.models import ModelRequestParameters
from pydantic_ai.models.openai import OpenAIChatModel, OpenAIResponsesModel
from pydantic_ai.providers.openai import OpenAIProvider


async def sdk(client, protocol):
    if protocol == 'responses':
        async with client.responses.stream(model='synthetic', input='offline') as stream:
            response = await stream.get_final_response()
        return [[c.call_id, c.arguments] for c in response.output if c.type == 'function_call'], response.status
    params = dict(model='synthetic', messages=[dict(role='user', content='offline')])
    if protocol == 'json':
        completion = await client.chat.completions.create(**params)
    else:
        async with client.chat.completions.stream(**params) as stream:
            completion = await stream.get_final_completion()
    choice = completion.choices[0]
    return [[c.id, c.function.arguments] for c in choice.message.tool_calls or []], choice.finish_reason


async def pydantic(client, protocol):
    model_class = OpenAIResponsesModel if protocol == 'responses' else OpenAIChatModel
    model = model_class('synthetic', provider=OpenAIProvider(openai_client=client))
    request = [ModelRequest(parts=[UserPromptPart(content='offline')])]
    params = ModelRequestParameters()
    if protocol == 'json':
        result = await model.request(request, None, params)
    else:
        async with model.request_stream(request, None, params) as stream:
            async for _ in stream:
                pass
            result = stream.get()
    return [[c.tool_call_id, c.args] for c in result.tool_calls], result.finish_reason


async def measure(consume, case, protocol):
    if not case.replace('-', '').isalnum() or protocol not in ('responses', 'chat', 'json'):
        raise ValueError('Unknown fixture')
    transport = DefaultAsyncHttpxClient(trust_env=False, follow_redirects=False)
    async with AsyncOpenAI(api_key='synthetic', http_client=transport, max_retries=0, timeout=5,
                           base_url=f'http://127.0.0.1:{port}/{case}/v1') as client:
        with warnings.catch_warnings(record=True) as seen:
            warnings.simplefilter('always', UserWarning)
            try:
                calls, finish = await consume(client, protocol)
            except UnexpectedModelBehavior:
                return 'rejected'
            return dict(calls=calls, finish=finish, warning=any(issubclass(w.category, UserWarning) for w in seen))


async def main():
    # Windows creates a private socket pair while starting the event loop.
    sys.addaudithook(restrict)
    sdk_pin, ai_pin, keys, *fixtures = sys.argv[2:]
    if version('openai') != sdk_pin or version('pydantic-ai-slim') != ai_pin:
        raise RuntimeError('Wrong client version')
    results = {}
    for key in keys.split(','):
        consume = sdk if key == 'python' else pydantic
        results[key] = {}
        for item in fixtures:
            case, protocol = item.split(':')
            results[key][case] = await measure(consume, case, protocol)
    # Private process pipe only; the parent compares these values, never prints them.
    print(json.dumps(results))


asyncio.run(main())
