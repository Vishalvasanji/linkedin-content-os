import { ConnectorError } from "./connector";

type Profile = {
  id: string; name: string; service: string; type: string; organizationId: string;
  isDisconnected: boolean; isLocked: boolean;
};
type Receipt = { id: string; status: string; channelId: string; text: string; assets: { id: string }[] };

function credentials() {
  const key = process.env.BUFFER_API_KEY?.trim();
  const channel = process.env.BUFFER_CHANNEL_ID?.trim();
  if (!key || !channel) throw new ConnectorError("Buffer is not configured here.",503,"BUFFER_CONFIG");
  return { authorization: "Bearer " + key, channel };
}

async function query<T>(document: string, variables: object): Promise<T> {
  const { authorization } = credentials();
  const response = await fetch("https://api.buffer.com", {
    method:"POST", redirect:"error", cache:"no-store", signal:AbortSignal.timeout(15000),
    headers:{ Authorization:authorization, "Content-Type":"application/json" },
    body:JSON.stringify({ query:document, variables })
  });
  const json = await response.json();
  if (!response.ok || json.errors?.length || !json.data) {
    throw new ConnectorError("Buffer could not verify this request. Check the connection and permissions.",502,"BUFFER_API");
  }
  return json.data as T;
}

export async function profile() {
  const { channel } = await query<{channel:Profile}>(
    "query Destination($id: ChannelId!) { channel(input:{id:$id}) { id name type service organizationId isDisconnected isLocked } }",
    {id:credentials().channel}
  );
  if (!channel || channel.id !== credentials().channel || channel.type !== "profile" ||
      channel.service !== "linkedin" || channel.isDisconnected !== false || channel.isLocked !== false || !channel.organizationId)
    throw new ConnectorError("Reconnect your LinkedIn profile in Buffer.",409,"CHANNEL_UNAVAILABLE");
  return channel;
}

export async function checkExisting(channel: Profile, text: string) {
  type Page = {posts:{edges:{node:{text:string}}[];pageInfo:{hasNextPage:boolean;endCursor:string}}};
  let after: string | null = null;
  for (let i=0; i<5; i++) {
    const data: Page = await query<Page>(
      `query Existing($input:PostsInput!,$after:String) {
        posts(input:$input,first:50,after:$after) {
          edges { node { text } }
          pageInfo { hasNextPage endCursor }
        }
      }`,
      {input:{organizationId:channel.organizationId,filter:{channelIds:[channel.id],status:["draft","scheduled","needs_approval","sending"]}}, after}
    );
    if (data.posts.edges.some(({node}) => node.text?.trim() === text.trim()))
      throw new ConnectorError("This text already exists in Buffer. Check your drafts and queue.",409,"DUPLICATE");
    if (!data.posts.pageInfo.hasNextPage) return;
    after = data.posts.pageInfo.endCursor;
    if (!after) break;
  }
  throw new ConnectorError("Unable to check all Buffer drafts. Review your queue first.",409,"CHECK_QUEUE");
}

export async function upload(file: File, organizationId: string) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const png = file.type === "image/png" && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const jpg = file.type === "image/jpeg" && bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  if ((!png && !jpg) || file.size>4000000)
    throw new ConnectorError("Choose a JPEG or PNG up to 4 MB.",400,"IMAGE_FORMAT");
  const encode = (s:string) => Buffer.from(s).toString("base64");
  const r = await fetch("https://uploads.buffer.com/uploads", {
    method:"POST", redirect:"error", cache:"no-store", signal:AbortSignal.timeout(25000),
    headers:{
      Authorization:credentials().authorization,
      "Tus-Resumable":"1.0.0", "Content-Type":"application/offset+octet-stream",
      "Upload-Length":String(file.size),
      "Upload-Metadata":"filename "+encode(png?"graphic.png":"graphic.jpg")+",organizationId "+encode(organizationId)
    }, body:bytes
  });
  const asset = await r.json().catch(()=>null);
  if (r.status!==201 || !asset?.id || asset.status!=="ready" || asset.type!=="image")
    throw new ConnectorError("Buffer could not accept the graphic. No draft was sent.",422,"UPLOAD_FAILED");
  return asset.id as string;
}

// No scheduling path. The client cannot supply a channel, publish mode, or remote media URL.
export async function createDraft(channel: Profile, text: string, assetId?: string) {
  try {
    const result = await query<{createPost:{post?:Receipt;__typename:string}}>(
      `mutation SaveDraft($input:CreatePostInput!) {
        createPost(input:$input) {
          __typename
          ... on PostActionSuccess { post { id channelId status text assets { id } } }
        }
      }`,
      {input:{channelId:channel.id, text, saveToDraft:true, schedulingType:"automatic", mode:"addToQueue",
        assets:assetId?[{image:{id:assetId}}]:[]}}
    );
    const post = result.createPost.post;
    if (!post && result.createPost.__typename !== "PostActionSuccess")
      throw new ConnectorError("Buffer declined the draft. Check your profile and draft limit.",422,"DECLINED");
    if (!post?.id || post.channelId!==channel.id || post.status!=="draft" || post.text!==text ||
        post.assets.length!==(assetId?1:0) || (assetId && post.assets[0].id!==assetId)) throw new Error();
    return {id:post.id,status:post.status,name:channel.name,graphic:!!assetId};
  } catch (err) {
    if (err instanceof ConnectorError && err.code==="DECLINED") throw err;
    throw new ConnectorError("Delivery unconfirmed. Check Buffer before trying again.",502,"UNCONFIRMED");
  }
}
