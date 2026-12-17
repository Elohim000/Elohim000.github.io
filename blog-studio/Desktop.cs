using System;
using System.Diagnostics;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Drawing;
using System.Text;
using System.IO;
using System.Net;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Runtime.InteropServices;
using System.Reflection;

[assembly: AssemblyTitle("Elohim Studio")]
[assembly: AssemblyDescription("Elohim 的小屋 · 仅在本机运行的写作与媒体管理工作台")]
[assembly: AssemblyCompany("Elohim")]
[assembly: AssemblyVersion("2.2.0.0")]
[assembly: AssemblyFileVersion("2.2.0.0")]

namespace ElohimStudio {
internal static class Program {
 internal static string Dir=Path.GetFullPath(AppDomain.CurrentDomain.BaseDirectory);
 internal static string Runtime=Path.Combine(Dir,"local");
 static Process child;
 static readonly StringBuilder errors=new StringBuilder();
 static readonly UTF8Encoding UTF8=new UTF8Encoding(false);
 internal static bool quitting;
 internal static string Url;
 internal static MainWindow gui;
 static bool check;
 internal static bool uiCheck,readingCheck;
 internal static int readStage=4;
 internal static long elapsed {get{return (long)(DateTime.Now-Process.GetCurrentProcess().StartTime).TotalMilliseconds;}}
 [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
 [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window,int command);
 [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 internal static void Log(string msg){
  try { Directory.CreateDirectory(Runtime);
   File.AppendAllText(Path.Combine(Runtime,check?"startup-check.log":"studio.log"),DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")+"  "+msg+Environment.NewLine,UTF8);
  }catch{}
 }
 internal static string NodePath(){
  string p=Environment.GetEnvironmentVariable("PATH")??"";
  foreach(string raw in p.Split(';')){
   try{string path=raw.Trim().Trim('"');if(path.Length>0&&Path.IsPathRooted(path)){string f=Path.Combine(path,"node.exe");if(File.Exists(f))return f;}}catch{}
  }
  string system=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
  if(File.Exists(system))return system;
  throw new Exception("未找到 Node.js。请安装 Node.js 22 或更高版本，并重新启动工作台。");
 }
 static string Get(string uri){
  var r=(HttpWebRequest)WebRequest.Create(uri);r.Proxy=null;r.Timeout=8000;r.AllowAutoRedirect=false;
  using(var response=(HttpWebResponse)r.GetResponse())
  using(var reader=new StreamReader(response.GetResponseStream(),Encoding.UTF8))return reader.ReadToEnd();
 }
 static void StartServer(){
  string server=Path.Combine(Dir,"server.js");string site=Path.GetFullPath(Path.Combine(Dir,".."));
  if(!File.Exists(server)||!File.Exists(Path.Combine(Dir,"index.html")))throw new Exception("工作台文件不完整。请将 EXE 留在博客项目的 blog-studio 目录中。");
  if(!File.Exists(Path.Combine(site,"_config.redefine.yml"))||!Directory.Exists(Path.Combine(site,"source","_posts")))throw new Exception("未在上一级找到 Hexo 站点。请从博客项目的 blog-studio 目录启动。");
  if(!Directory.Exists(Path.Combine(site,"node_modules","hexo")))throw new Exception("博客依赖不完整，未找到 Hexo。请先在项目内恢复 Node 依赖。");
  var psi=new ProcessStartInfo(NodePath(),"\""+server+"\" --desktop");
  psi.WorkingDirectory=Dir;psi.UseShellExecute=false;psi.RedirectStandardInput=true;psi.RedirectStandardOutput=true;psi.RedirectStandardError=true;
  psi.StandardErrorEncoding=Encoding.UTF8;psi.StandardOutputEncoding=Encoding.UTF8;psi.CreateNoWindow=true;psi.WindowStyle=ProcessWindowStyle.Hidden;
  child=new Process{StartInfo=psi};
  child.ErrorDataReceived+=delegate(object sender,DataReceivedEventArgs args){if(!String.IsNullOrEmpty(args.Data)){lock(errors){if(errors.Length<3000)errors.AppendLine(args.Data);}}};
  child.Start();child.BeginErrorReadLine();
  var first=child.StandardOutput.ReadLineAsync();
  if(!first.Wait(18000))throw new Exception("本地服务启动超时，请稍后重试。");
  string line=first.Result??"";
  Uri app;
  if(!line.StartsWith("STUDIO_READY ")||!Uri.TryCreate(line.Substring(13),UriKind.Absolute,out app)||app.Scheme!="http"||app.Host!="127.0.0.1"||app.AbsolutePath!="/"){
   if(child.HasExited)child.WaitForExit();
   throw new Exception("博客管理服务启动失败，请确认 Node、站点结构及主题设置。\r\n"+errors);
  }
  Url=app.GetLeftPart(UriPartial.Authority);
  if(!Get(Url+"/").Contains("Elohim 的小屋")||!Get(Url+"/app.js").Contains("function save(")||Get(Url+"/style.css").Length<1000)throw new Exception("界面文件自检未通过，请检查工作台是否完整。");
  child.EnableRaisingEvents=true;
  child.Exited+=delegate{if(!quitting&&gui!=null&&!gui.IsDisposed&&gui.IsHandleCreated){try{gui.BeginInvoke((MethodInvoker)delegate{if(!quitting)gui.Failure("本地服务已停止。请关闭后重开工作台。");});}catch{}}};
 }
 static void Stop(){
  quitting=true;
  if(child==null)return;
  try{if(!child.HasExited){child.StandardInput.WriteLine("exit");child.StandardInput.Close();if(!child.WaitForExit(7000))child.Kill();}Log("本次本地服务已停止。");}catch{}finally{child.Dispose();}
 }
 static int Check(){
  var html=Get(Url+"/");
  const string marker="name=\"studio-key\" content=\"";
  int at=html.IndexOf(marker,StringComparison.Ordinal);if(at<0)throw new Exception("自检无法读取界面。");
  string key=html.Substring(at+marker.Length,40);
  var r=(HttpWebRequest)WebRequest.Create(Url+"/api/state");r.Proxy=null;r.Timeout=9000;r.Method="POST";r.Headers.Set("Origin",Url);r.Headers.Set("X-Studio-Key",key);r.ContentType="application/json";
  var data=Encoding.UTF8.GetBytes("{}");r.ContentLength=data.Length;using(var stream=r.GetRequestStream()){stream.Write(data,0,data.Length);}
  using(var response=(HttpWebResponse)r.GetResponse())
  using(var reader=new StreamReader(response.GetResponseStream(),Encoding.UTF8)){
   var state=reader.ReadToEnd();if(!state.Contains("\"songs\":[")||!state.Contains("\"list\":["))throw new Exception("文章或歌单读取失败。");
   Log("PASS  首页、程序脚本、样式表、文章与音乐数据读取通过："+Url);
  }
  return 0;
 }
 [STAThread] public static int Main(string[] args){
  readingCheck=args.Length>=1&&args[0]=="--check-markdown";
  if(readingCheck&&args.Length==2){int k;if(int.TryParse(args[1],out k)&&k>=1&&k<=4)readStage=k;}
  uiCheck=readingCheck||(args.Length==1&&args[0]=="--check-ui");
  check=uiCheck||(args.Length==1&&args[0]=="--check");
  Mutex gate=null;bool acquired=false;
  try{
   Directory.CreateDirectory(Runtime);
   if(!check){
    bool fresh;gate=new Mutex(true,"Local\\ElohimBlogStudioV2_2026",out fresh);acquired=fresh;
    if(!fresh){
     foreach(var other in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName)){
      if(other.Id!=Process.GetCurrentProcess().Id&&other.MainWindowHandle!=IntPtr.Zero){ShowWindowAsync(other.MainWindowHandle,9);SetForegroundWindow(other.MainWindowHandle);break;}
     }return 0;
    }
   }
   if(!check||uiCheck){
    SetProcessDPIAware();Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   }
   string version=CoreWebView2Environment.GetAvailableBrowserVersionString();
   if(String.IsNullOrEmpty(version))throw new Exception("未找到 Microsoft Edge WebView2 运行时。");
   Log("WebView2 "+version+"  "+(check?"启动自检":"正在启动工作台"));
   StartServer();
   if(uiCheck){
    Log("本地服务及静态界面 "+elapsed+" ms");
    using(gui=new MainWindow())return gui.RunUiCheck();
   }
   if(check)return Check();
   gui=new MainWindow();Application.Run(gui);return 0;
  }catch(Exception ex){Log("ERROR "+ex.Message);if(!check)MessageBox.Show(ex.Message+"\r\n\r\n详情：blog-studio\\local\\studio.log","工作台未能启动",MessageBoxButtons.OK,MessageBoxIcon.Warning);return 1;}
  finally{Stop();if(gate!=null){if(acquired)gate.ReleaseMutex();gate.Dispose();}}
 }
}
internal class MainWindow:Form{
 readonly WebView2 view=new WebView2();
 readonly Label splash=new Label();
 bool unsaved;
 JbSource jbSource;
 internal MainWindow(){
  Text="Elohim 的小屋  ·  写作工作台";string iconPath=Path.Combine(Program.Dir,"studio.ico");
  Icon=File.Exists(iconPath)?new Icon(iconPath,SystemInformation.IconSize):Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  BackColor=Color.FromArgb(244,248,250);AutoScaleMode=AutoScaleMode.Dpi;
  StartPosition=FormStartPosition.CenterScreen;
  Rectangle screen=Screen.PrimaryScreen.WorkingArea;
  Size=new Size(Math.Min(1420,screen.Width-44),Math.Min(960,screen.Height-48));
  MinimumSize=new Size(Math.Min(screen.Width,720),Math.Min(screen.Height,540));
  splash.Text="正在打开小屋…";splash.Font=new Font("Microsoft YaHei UI",13);splash.ForeColor=Color.FromArgb(36,97,124);splash.TextAlign=ContentAlignment.MiddleCenter;splash.Dock=DockStyle.Fill;
  view.Dock=DockStyle.Fill;view.DefaultBackgroundColor=BackColor;Controls.Add(view);Controls.Add(splash);splash.BringToFront();
  Shown+=Boot;
  FormClosing+=delegate(object sender,FormClosingEventArgs args){
   if(unsaved&&args.CloseReason==CloseReason.UserClosing&&MessageBox.Show(this,"还有未保存的编辑。确定要退出吗？","离开工作台",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)args.Cancel=true;
   if(!args.Cancel)Program.quitting=true;
  };
 }
 bool completed;
 int result=1;
 internal int RunUiCheck(){
  ShowInTaskbar=false;Opacity=0;
  // Never show the window or enter the normal startup path. Create controls
  // and process events strictly so the same native renderer can initialize.
  var formHandle=Handle;var browserHandle=view.Handle;
  using(var timeout=new System.Windows.Forms.Timer{Interval=Program.readingCheck?21000:22000}){
   timeout.Tick+=delegate{Failure("WebView2 应用自检超时。");};
   timeout.Start();
   BeginInvoke((MethodInvoker)delegate{Boot(this,EventArgs.Empty);});
   Application.Run();timeout.Stop();
   return result;
  }
 }
 void FinishUi(int code){
  if(completed)return;completed=true;result=code;
  BeginInvoke((MethodInvoker)delegate{Application.ExitThread();});
 }
 async Task EnterPreviewText(CoreWebView2 core,string id,string input){
  await core.ExecuteScriptAsync("document.getElementById('"+id+"').focus()");
  string encoded=new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {text=input});
  await core.CallDevToolsProtocolMethodAsync("Input.insertText",encoded);
  var len=await core.ExecuteScriptAsync("document.getElementById('"+id+"').value.length");
  if(len=="0")throw new Exception("WebView2 本地输入尚未完成。");
 }
 int readStep;
 async Task ReadStep(CoreWebView2 core,string label){
  string start=await core.ExecuteScriptAsync(@"(()=>{
    const b=document.querySelector('#body');
    if(!b||b.offsetWidth===0)return false;
    window.__studioBefore=[b.value,b.selectionStart,b.selectionEnd,document.querySelector('#title').value];
    document.querySelector('#articlePreview').click();
    return document.querySelector('#reader').open
  })()");
  if(start!="true")throw new Exception("预览没有打开："+label);
  for(int j=0;j<200&&!completed;j++){
   string ready=await core.ExecuteScriptAsync(@"(()=>{const box=document.querySelector('#paper');return !box.hidden&&box.clientHeight>0&&document.querySelector('#readerState').hidden})()");
   if(ready=="true")break;
   if(j==199)throw new Exception("预览加载超时："+label);
   await Task.Delay(60);
  }
  Program.Log("原生文档加载事件完成："+label);
  if(++readStep==Program.readStage){
  // Capture once per hidden host; some WebView2 builds freeze hidden compositor
  // frames following preview capture. All prior stages still use the real controls.
  Width+=2;PerformLayout();
  await Task.Delay(480);
  Directory.CreateDirectory(Path.Combine(Program.Runtime,"screens"));
  string imagePath=Path.Combine(Program.Runtime,"screens",label+".png");
  using(var mem=new MemoryStream()){
   await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,mem);
   mem.Position=0;int ink=0,blue=0;
   using(var shot=new Bitmap(mem)){
    // Sample only the actual reader paper below the toolbar, not modal chrome.
    for(int y=(int)(shot.Height*.19);y<shot.Height*.91;y+=2){
     for(int x=(int)(shot.Width*.09);x<shot.Width*.90;x+=2){
      var c=shot.GetPixel(x,y);
      if(c.R<158&&c.G<176&&c.B<195)ink++;
      if(c.B>c.R+45&&c.B>150)blue++;
     }
    }
   }
   File.WriteAllBytes(imagePath,mem.ToArray());
   Program.Log("WebView2 "+label+" 实际正文像素(1/4)="+ink+" 蓝色="+blue+" 图像字节="+mem.Length);
   if(ink<20)throw new Exception("预览内容区域未观察到文字："+label);
   if(label=="15-native-paste"&&blue<500)throw new Exception("未观察到示例预览图像。");
  }
  }
  string back=await core.ExecuteScriptAsync(@"(()=>{
   const b=document.querySelector('#body');
   document.querySelector('#editAgain').click();
   return !document.querySelector('#reader').open&&JSON.stringify(window.__studioBefore)===JSON.stringify([b.value,b.selectionStart,b.selectionEnd,document.querySelector('#title').value])
  })()");
  if(back!="true")throw new Exception("预览退出正文或选区发生变化："+label);
  await Task.Delay(150);
  if(readStep==Program.readStage){Program.Log("PASS 真实 WebView2 已返回编辑，选区和文字保持："+label);FinishUi(0);}
 }
 async Task CheckReading(CoreWebView2 core){
  var fresh=await core.ExecuteScriptAsync(@"(()=>{
   document.querySelector('#new').click();
   return document.querySelector('#workspace').offsetHeight>0&&document.querySelector('#body').value===''&&document.querySelector('#title').value===''
  })()");
  if(fresh!="true")throw new Exception("新建空稿未就绪");
  await ReadStep(core,"12-native-empty");if(completed)return;
  await EnterPreviewText(core,"title","新建文章 · 原生预览");
  await ReadStep(core,"13-native-title");if(completed)return;
  foreach(var part in new[]{"## ","海上来信","\n\n","这里有 ","**加粗**","，还有 ","*斜体*","。"}){
   await EnterPreviewText(core,"body",part);
  }
  await ReadStep(core,"14-native-typing");if(completed)return;
  await core.ExecuteScriptAsync("document.querySelector('#body').select()");
  await EnterPreviewText(core,"body","## 正文小标题\n\n一段 **粗体** 和 *斜体*，公式 $x^2$。\n\n$$\n\\frac{1}{3}\n$$\n\n![海面](/img/wallpapers/cover-sea.jpg)\n");
  await core.ExecuteScriptAsync("document.querySelector('#body').setSelectionRange(3,7)");
  await ReadStep(core,"15-native-paste");if(completed)return;
  Program.Log("PASS 原生新建空稿、仅标题、连续输入、成段输入、临时预览返回。未保存或构建。");
  FinishUi(0);
 }
 async void Probe(CoreWebView2 core){
  try{
   for(int n=0;n<140&&!completed;n++){
    string ready=await core.ExecuteScriptAsync("document.documentElement.dataset.ready==='true'&&!!document.querySelector('#lib button')&&document.querySelector('#lib button').offsetHeight>0");
    if(ready=="true"){
     if(Program.readingCheck){await CheckReading(core);return;}
     long load=Program.elapsed;
     var tick=Stopwatch.StartNew();
     await core.ExecuteScriptAsync("document.querySelector('#lib button').click()");
     for(int j=0;j<110&&!completed;j++){
      string valid=await core.ExecuteScriptAsync("(()=>{const area=document.querySelector('#body');return area.offsetHeight>0&&!area.readOnly&&!area.disabled&&area.value.length>0&&!!document.querySelector('#workspace:not([hidden])')})()");
      if(valid=="true"){
       tick.Stop();
       Program.Log("PASS  WebView2 原生窗口控件 (隐藏), 进程到文章库 DOM "+load+" ms, 点击首篇到可编辑 "+tick.ElapsedMilliseconds+" ms, 仅检查本地数据，无保存。");
       FinishUi(0);return;
      }
      await Task.Delay(12);
     }
     if(!completed)Failure("文章库可见，但首篇正文未能就绪。");return;
    }
    await Task.Delay(32);
   }
   if(!completed)Failure("WebView2 已加载，文章库未就绪。");
  }catch(Exception ex){Failure("WebView2 自检失败："+ex.Message);}
 }
 internal void Failure(string msg){Program.Log("ERROR "+msg);if(Program.uiCheck){FinishUi(1);return;}splash.Text=msg;splash.Visible=true;splash.BringToFront();}
 async void Boot(object sender,EventArgs args){
  try{
   var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Runtime,Program.uiCheck?"webview-check":"webview"));
   await view.EnsureCoreWebView2Async(env);
   var core=view.CoreWebView2;core.Settings.AreDevToolsEnabled=false;core.Settings.IsStatusBarEnabled=false;core.Settings.AreHostObjectsAllowed=false;
   core.NavigationStarting+=delegate(object s,CoreWebView2NavigationStartingEventArgs a){if(!a.Uri.StartsWith(Program.Url+"/",StringComparison.Ordinal))a.Cancel=true;};
   core.NewWindowRequested+=delegate(object s,CoreWebView2NewWindowRequestedEventArgs a){
    a.Handled=true;if(Program.uiCheck)return;Uri target;
    if(a.IsUserInitiated&&Uri.TryCreate(a.Uri,UriKind.Absolute,out target)&&target.Scheme=="http"&&target.Host=="127.0.0.1"&&target.UserInfo==""){
     try{Process.Start(new ProcessStartInfo(target.AbsoluteUri){UseShellExecute=true});}catch{Failure("本机预览无法打开，请检查默认浏览器。");}
    }
   };
   core.WebMessageReceived+=delegate(object s,CoreWebView2WebMessageReceivedEventArgs a){
    if(!a.Source.StartsWith(Program.Url+"/",StringComparison.Ordinal))return;
    try{
      var v=a.TryGetWebMessageAsString();
      if(v=="dirty"||v=="clean"){unsaved=v=="dirty";return;}

      if(v==null||v.Length>1000||!v.StartsWith("jbs:",StringComparison.Ordinal))return;
      ProcessMusic(core,v.Substring(4));

    }catch{}
   };
   core.NavigationCompleted+=delegate(object s,CoreWebView2NavigationCompletedEventArgs a){
    if(a.IsSuccess){splash.Visible=false;if(Program.uiCheck)Probe(core);else view.Focus();}
    else Failure("无法加载本机工作台："+a.WebErrorStatus+"。请关闭后重试。");
   };
   core.Navigate(Program.Url+"/");
  }catch(Exception e){Failure("启动窗口失败："+e.Message);}
 }

 async void ProcessMusic(CoreWebView2 core,string raw){
   string id=null;
   var serializer=new JavaScriptSerializer();
   try{
     var request=serializer.Deserialize<Dictionary<string,string>>(raw);
     if(request==null||!request.TryGetValue("id",out id)||!System.Text.RegularExpressions.Regex.IsMatch(id??"","^[0-9]{1,9}$"))return;
     if(jbSource==null)jbSource=new JbSource(this);
     var result=await jbSource.Run(request);
     if(!IsDisposed)core.PostWebMessageAsString("jb-result:"+serializer.Serialize(new {id=id,result=result}));
   }catch(Exception ex){
     var msg=ex.GetBaseException().Message;
     Program.Log("音乐操作未完成："+msg);
     if(!IsDisposed&&id!=null)core.PostWebMessageAsString("jb-result:"+serializer.Serialize(new {id=id,error=msg}));
   }
 }

}

internal sealed class JbSource : IDisposable {
 readonly WebView2 web=new WebView2();
 readonly Control host;
 readonly JavaScriptSerializer json=new JavaScriptSerializer();
 Task init;
 bool busy;
 string ticket="";
 Track[] hits=new Track[0];
 const string Home="https://www.jbsou.cn";
 const int MaxBytes=32*1024*1024;
 public sealed class Track {
   public string name {get;set;}
   public string artist {get;set;}
   public int slot {get;set;}
 }
 static bool IsSite(string raw) {
   Uri u;return Uri.TryCreate(raw,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.IsDefaultPort&&u.Host=="www.jbsou.cn"&&u.UserInfo=="";
 }
 internal JbSource(Control host){this.host=host;}
 public void Dispose(){web.Dispose();}
 async Task Initialize(){
   web.Location=new Point(0,0);web.Size=new Size(1024,720);web.TabStop=false;
   host.Controls.Add(web);web.SendToBack(); var handle=web.Handle;
   var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Runtime,"source-jbsou"));
   await web.EnsureCoreWebView2Async(env);
   var core=web.CoreWebView2;core.IsMuted=true;
   core.Settings.IsWebMessageEnabled=false;core.Settings.AreHostObjectsAllowed=false;
   core.Settings.AreDevToolsEnabled=false;core.Settings.AreDefaultContextMenusEnabled=false;
   core.Settings.IsPasswordAutosaveEnabled=false;core.Settings.IsGeneralAutofillEnabled=false;
   core.NewWindowRequested+=(s,e)=>e.Handled=true;
   core.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
   core.DownloadStarting+=(s,e)=>e.Cancel=true;
   core.NavigationStarting+=(s,e)=>{if(!IsSite(e.Uri))e.Cancel=true;};
   core.FrameNavigationStarting+=(s,e)=>{e.Cancel=true;};
   core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
   core.WebResourceRequested+=(s,e)=>{
     Uri u;
     var ok=Uri.TryCreate(e.Request.Uri,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.IsDefaultPort&&u.UserInfo==""&&
       (u.Host=="www.jbsou.cn"||u.Host=="img4.kuwo.cn"||u.Host=="cdn.jsdelivr.net"||u.Host=="cdn.bootcdn.net");
     if(!ok||e.ResourceContext==CoreWebView2WebResourceContext.Media)
       e.Response=env.CreateWebResourceResponse(new MemoryStream(),403,"Blocked","");
   };
 }
 static string Field(Dictionary<string,string> input,string key,int max,bool optional=false) {
   string value;
   if(!input.TryGetValue(key,out value)||value==null||value.Length>max||(!optional&&value.Length==0))
     throw new Exception("音乐请求参数不完整。");
   return value.Trim();
 }
 internal async Task<object> Run(Dictionary<string,string> input){
   if(busy)throw new Exception("正在处理上一条音乐请求。");
   busy=true;
   try {
     var command=Field(input,"command",10);
     if(command=="search"){
       hits=new Track[0];ticket="";
       var title=Field(input,"title",100,true);var artist=Field(input,"artist",100,true);
       var query=title.Length>0?title:artist;
       if(query.Length==0)throw new Exception("请输入歌名或歌手。");
       if(init==null||init.IsFaulted)init=Initialize();
       if(await Task.WhenAny(init,Task.Delay(18000))!=init)throw new Exception("启动音源超时，请重试。");
       await init;
       var core=web.CoreWebView2;var nav=new TaskCompletionSource<CoreWebView2NavigationCompletedEventArgs>(TaskCreationOptions.RunContinuationsAsynchronously);
       EventHandler<CoreWebView2NavigationCompletedEventArgs> loaded=(s,e)=>nav.TrySetResult(e);
       core.NavigationCompleted+=loaded;
       try {
         core.Navigate(Home+"/?name="+Uri.EscapeDataString(query)+"&type=kuwo");
         if(await Task.WhenAny(nav.Task,Task.Delay(15000))!=nav.Task)throw new Exception("音源搜索超时。");
         var res=await nav.Task;
         if(!res.IsSuccess||res.HttpStatusCode>=400)throw new Exception("音源页面无法打开："+(res.HttpStatusCode>0?"HTTP "+res.HttpStatusCode:res.WebErrorStatus.ToString()));
       } finally {core.NavigationCompleted-=loaded;}
       const string extract=@"(()=>Array.from(document.querySelectorAll('.aplayer-list li')).slice(0,30).map((e,slot)=>({slot,name:(e.querySelector('.aplayer-list-title')?.textContent||'').trim(),artist:(e.querySelector('.aplayer-list-author')?.textContent||'').trim()})).filter(x=>x.name.length>0&&x.name.length<=100&&x.artist.length>0&&x.artist.length<=100))()";
       int attempt=0;
       while(attempt++<46&&IsSite(core.Source)){
         hits=json.Deserialize<Track[]>(await core.ExecuteScriptAsync(extract))??new Track[0];
         if(hits.Length>0)break;
         await Task.Delay(200);
       }
       ticket=Guid.NewGuid().ToString("N");
       var ranked=artist.Length==0?hits:hits.OrderByDescending(t=>t.artist.IndexOf(artist,StringComparison.OrdinalIgnoreCase)>=0).ToArray();
       return new {ticket=ticket,hits=ranked};
     }
     if(command!="download")throw new Exception("不支持的音乐操作。");
     var rev=Field(input,"rev",64);
     if(!System.Text.RegularExpressions.Regex.IsMatch(rev,"^[a-f0-9]{64}$")||ticket.Length==0||Field(input,"ticket",32)!=ticket)
       throw new Exception("搜索结果已过期，请重新搜索。");
     int slot;
     if(!int.TryParse(Field(input,"slot",2),out slot))throw new Exception("歌曲编号无效。");
     var track=hits.FirstOrDefault(t=>t.slot==slot);
     if(track==null)throw new Exception("歌曲不在本次搜索结果中。");
     var browser=web.CoreWebView2;var source=browser.Source;
     if(!IsSite(source))throw new Exception("音源页面已失效，请重新搜索。");
     var expectation=json.Serialize(new {slot=slot,name=track.name,artist=track.artist});
     const string click=@"(x=>{const r=document.querySelectorAll('.aplayer-list li')[x.slot];if(!r||r.querySelector('.aplayer-list-title')?.textContent.trim()!==x.name||r.querySelector('.aplayer-list-author')?.textContent.trim()!==x.artist)return false;r.click();return true;})";
     if(await browser.ExecuteScriptAsync(click+"("+expectation+")")!="true")throw new Exception("音源结果变了，请重新搜索。");
     const string pick=@"(()=>{const ins=Array.from(document.querySelectorAll('input')).filter(e=>e.getClientRects().length&&e.value);
       const n=ins.findIndex(e=>{try{const u=new URL(e.value,location.href);return u.origin===location.origin&&u.pathname==='/api.php'&&u.searchParams.get('get')==='url'&&u.searchParams.get('type')==='kw'}catch{return false}});
       if(n<0)return null;
       const vals=ins.slice(n+1).map(e=>e.value.trim()).filter(t=>t&&!/^https?:\/\//.test(t)&&!/^\d+$/.test(t));
       if(vals.length<2)return null;
       return {url:ins[n].value,name:vals[0],artist:vals[1]};})()";
     Uri media=null;
     for(int i=0;i<75;i++){
       if(source!=browser.Source)throw new Exception("音源页面已切换。");
       var got=json.Deserialize<Dictionary<string,string>>(await browser.ExecuteScriptAsync(pick));
       if(got!=null&&got["name"]==track.name&&got["artist"]==track.artist&&Uri.TryCreate(got["url"],UriKind.Absolute,out media)&&IsSite(media.AbsoluteUri)&&media.AbsolutePath=="/api.php"&&media.Fragment=="")break;
       media=null;await Task.Delay(160);
     }
     if(media==null)throw new Exception("没有取得所选版本的公开 MP3 链接，未写入歌单。");
     var data=await NormalDownload(media);
     var saved=await Task.Run(()=>SendLocal(track.name,track.artist,rev,0,data));
     Program.Log("音乐下载并加入歌单成功（"+data.Length+" 字节）。");
     return saved;
   } finally {busy=false;}
 }

 async Task<byte[]> NormalDownload(Uri link){
  var script=Path.Combine(Program.Dir,"public-mp3.cjs");
  var info=new ProcessStartInfo(Program.NodePath(),"\""+script+"\""){WorkingDirectory=Program.Dir,UseShellExecute=false,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardErrorEncoding=Encoding.UTF8,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden};
  using(var p=Process.Start(info)){
   var err=p.StandardError.ReadToEndAsync();
   var content=Task.Run(()=>{using(var outbuf=new MemoryStream()){p.StandardOutput.BaseStream.CopyTo(outbuf);return outbuf.ToArray();}});
   p.StandardInput.WriteLine(link.AbsoluteUri);p.StandardInput.Close();
   if(!await Task.Run(()=>p.WaitForExit(52000))){try{p.Kill();}catch{}throw new Exception("公开链接下载超时。");}
   var message=(await err).Trim();
   if(p.ExitCode!=0)throw new Exception(message.Length>220||message.Length==0?"公开链接下载失败。":message);
   var data=await content;
   if(data.Length<150000||data.Length>MaxBytes)throw new Exception("不完整的 MP3，未写歌单。");
   return data;
  }
 }

Dictionary<string,object> SendLocal(string name,string artist,string rev,double expected,byte[] b){
   var server=Program.Url;
   string html;
   using(var client=new WebClient{Proxy=null,Encoding=Encoding.UTF8})html=client.DownloadString(server+"/");
   const string marker="name=\"studio-key\" content=\"";
   int off=html.IndexOf(marker,StringComparison.Ordinal);
   if(off<0)throw new Exception("本地工作台未就绪。");
   string key=html.Substring(off+marker.Length,40);
   var data=Encoding.UTF8.GetBytes(json.Serialize(new {name=name,artist=artist,rev=rev,expected=expected}));
   var len=BitConverter.GetBytes(System.Net.IPAddress.HostToNetworkOrder(data.Length));
   var req=(HttpWebRequest)WebRequest.Create(server+"/api/source-import");
   req.Proxy=null;req.Timeout=20000;req.ReadWriteTimeout=20000;req.AllowAutoRedirect=false;req.Method="POST";req.ContentType="application/octet-stream";
   req.Headers["Origin"]=server;req.Headers["X-Studio-Key"]=key;req.ContentLength=4+data.LongLength+b.LongLength;
   try {
     using(var body=req.GetRequestStream()){body.Write(len,0,4);body.Write(data,0,data.Length);body.Write(b,0,b.Length);}
     using(var response=req.GetResponse())using(var reader=new StreamReader(response.GetResponseStream(),Encoding.UTF8))return json.Deserialize<Dictionary<string,object>>(reader.ReadToEnd());
   } catch(WebException e) {
     if(e.Response==null)throw;
     using(var response=e.Response)using(var stream=new StreamReader(response.GetResponseStream(),Encoding.UTF8)){
       var failure=json.Deserialize<Dictionary<string,string>>(stream.ReadToEnd());
       throw new Exception(failure.ContainsKey("error")?failure["error"]:"本地工作台未能加入歌曲。");
     }
   }
 }
}
}
