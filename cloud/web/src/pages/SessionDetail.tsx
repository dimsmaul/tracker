import { ArrowLeft, Bot, ChevronDown, ChevronRight, Info, MessageSquareOff, TriangleAlert, Wrench, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Empty, HeaderAction, Load, PageNote,PersonAvatar, Value } from '@/components/shared'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ApiError, type SessionDetail as Detail, type SessionRequest } from '@/lib/api'
import { duration, millis, num, sum, usd, when } from '@/lib/format'
import { useApi, useToolName } from '@/lib/queries'
import { tokens } from '@/lib/tokens'

const unique = (values: (string | null)[]) => [...new Set(values.filter(Boolean))].join(', ')

const METRICS: Record<string, string> = {
  active_seconds: 'Active time',
  lines_added: 'Lines added',
  lines_removed: 'Lines removed',
  commits: 'Commits',
  pull_requests: 'Pull requests',
}

function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className={label === 'Account' ? 'col-span-2 min-w-0' : 'min-w-0'}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="break-words tabular-nums">
            <Value>{value}</Value>
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Fold({ label, icon: Icon, children }: { label: string; icon: LucideIcon; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const Arrow = open ? ChevronDown : ChevronRight
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="min-w-0">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
          <Arrow />
          <Icon />
          {label}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 space-y-3">{children}</CollapsibleContent>
    </Collapsible>
  )
}

function Text({ label, text, className }: { label: string; text: string | null; className?: string }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-1 text-xs font-medium text-muted-foreground">{label}</h3>
      <div tabIndex={0} className={`max-h-80 overflow-auto rounded-lg p-3 text-sm break-words whitespace-pre-wrap ${className ?? 'bg-muted'}`}>
        <Value>{text}</Value>
      </div>
    </div>
  )
}

const raw = (value: unknown) =>
  value === null || value === undefined ? null : typeof value === 'string' ? value : JSON.stringify(value, null, 2)

function Turn({ request, index }: { request: SessionRequest; index: number }) {
  const failed = request.status !== null && request.status !== 'ok'
  const split = tokens([request])
  return (
    <li className="grid gap-3">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        <h2>
          Request {index + 1} · {when(request.occurred_at)}
        </h2>
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="flex justify-end gap-3">
        <div className="w-full max-w-[85%]">
          <Text label="Prompt" text={request.prompt} />
        </div>
        <PersonAvatar name={request.user ?? '?'} className="size-8" />
      </div>
      <div className="flex gap-3">
        <Avatar className="size-8 border">
          <AvatarFallback className="bg-background">
            <Bot className="size-4" />
          </AvatarFallback>
        </Avatar>
        <div className="grid w-full max-w-[85%] min-w-0 gap-2">
          {failed && (
            <Badge variant="outline" className="border-destructive text-destructive">
              <TriangleAlert />
              {request.status}
            </Badge>
          )}
          {request.error && <p className="text-sm break-words text-destructive">{request.error}</p>}
          <Text label="Response" text={request.response} className="border bg-card" />
          {request.tools && request.tools.length > 0 && (
            <Fold label={`Tools (${request.tools.length})`} icon={Wrench}>
              {request.tools.map((tool, i) => (
                <div key={i} className="space-y-2 rounded-lg border p-3">
                  <p className="text-sm break-words">
                    <span className="font-medium">{tool.name ?? 'Tool'}</span>
                    <span className="text-muted-foreground">
                      {' '}
                      · {tool.success === null ? 'status not available' : tool.success ? 'succeeded' : 'failed'}
                      {tool.duration_ms !== null && ` · ${millis(tool.duration_ms)}`}
                    </span>
                  </p>
                  <Text label="Input" text={raw(tool.input)} />
                  <Text label="Output" text={raw(tool.output)} />
                </div>
              ))}
            </Fold>
          )}
          <p className="text-xs text-muted-foreground tabular-nums">
            {[
              request.model ?? 'Model not available',
              split.total === null ? 'Tokens not available' : `${num(split.total)} tokens`,
              request.cost_usd_estimate === null ? 'Cost not available' : `${usd(request.cost_usd_estimate)} estimated`,
              millis(request.duration_ms) ?? 'Duration not available',
            ].join(' · ')}
          </p>
          <Fold label="Details" icon={Info}>
            <Facts
              items={[
                ['Input + output', num(split.direct)],
                ['Cache', num(split.cache)],
                ['Tokens in', num(request.tokens_input)],
                ['Tokens out', num(request.tokens_output)],
                ['Cache read', num(request.tokens_cache_read)],
                ['Cache write', num(request.tokens_cache_write)],
                ['Reasoning tokens', num(request.tokens_reasoning)],
                ['Provider', request.provider],
                ['Status', request.status],
                ['Attempt', num(request.attempt)],
                ['First response', millis(request.ttft_ms)],
                ['Reasoning effort', request.reasoning_effort],
                ['Service tier', request.service_tier],
                ['Project', request.project],
                ['Path', request.path],
                ['Repository', request.repo],
                ['Branch', request.branch],
                ['Request ID', request.request_id],
              ]}
            />
          </Fold>
        </div>
      </div>
    </li>
  )
}

function Content({ detail, tool }: { detail: Detail; tool: string }) {
  const { requests, activity } = detail
  const first = requests[0]
  const last = requests[requests.length - 1]
  const hasChat = requests.some((r) => r.prompt !== null || r.response !== null || r.tools !== null)
  const metrics = [...new Set(activity.map((item) => item.metric))]
  const split = tokens(requests)
  const metric = (name: string) => sum(activity.filter((a) => a.metric === name).map((a) => a.value))
  return (
    <div className="grid items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_20rem] md:gap-6">
      <Card className="gap-3 py-4 @4xl/main:sticky @4xl/main:top-4 @4xl/main:order-last">
        <CardHeader className="px-4">
          <CardTitle>{unique(requests.map((r) => r.user)) || 'Person not available'}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 px-4">
          <Facts
            items={[
              ['Account', unique([...requests, ...activity].map((r) => r.account))],
              ['Tool', tool],
              ['Started', when(first?.occurred_at)],
              ['Total tokens', num(split.total)],
              ['Estimated cost', usd(sum(requests.map((r) => r.cost_usd_estimate)))],
              ...(metrics.includes('active_seconds') ? [['Active time', duration(metric('active_seconds'))] as [string, ReactNode]] : []),
            ]}
          />
          <Fold label="Session details" icon={Info}>
            <Facts
              items={[
                ['Requests', num(requests.length)],
                ['Input + output', num(split.direct)],
                ['Cache', num(split.cache)],
                ['Ended', when(last?.occurred_at)],
                ['Tool version', unique(requests.map((r) => r.tool_version))],
                ['Models', unique(requests.map((r) => r.model))],
                ['Projects', unique(requests.map((r) => r.project))],
                ...metrics
                  .filter((name) => name !== 'active_seconds')
                  .map((name): [string, ReactNode] => [METRICS[name] ?? name, num(metric(name))]),
              ]}
            />
          </Fold>
        </CardContent>
      </Card>
      <div className="grid min-w-0 gap-4">
        {!hasChat && (
          <Alert role="status">
            <MessageSquareOff />
            <AlertTitle>Chat content is not available for this session.</AlertTitle>
          </Alert>
        )}
        <ol className="grid gap-6">
          {requests.map((request, index) => (
            <Turn key={index} request={request} index={index} />
          ))}
        </ol>
      </div>
    </div>
  )
}

export default function SessionDetail() {
  const [params] = useSearchParams()
  const toolName = useToolName()
  const detail = useApi<Detail>(`/api/session-detail?${params}`, 0)
  const missing = detail.error instanceof ApiError && [400, 404].includes(detail.error.status)
  return (
    <>
      <PageNote>Everything recorded in session {params.get('session') ?? ''}.</PageNote>
      <HeaderAction>
        <Button asChild variant="outline" size="sm">
          <Link to="/sessions">
            <ArrowLeft />
            Back to sessions
          </Link>
        </Button>
      </HeaderAction>
      {missing ? (
        <Empty icon={MessageSquareOff} title="Session not found">
          This session does not exist or has been deleted.
        </Empty>
      ) : (
        <Load query={detail}>{(data) => <Content detail={data} tool={toolName(data.tool)} />}</Load>
      )}
    </>
  )
}
