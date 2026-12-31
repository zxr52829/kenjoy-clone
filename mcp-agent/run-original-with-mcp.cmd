@echo off
setlocal
rem 启动原版奎享雕刻（工作区副本，破解版：无激活框、无 core 加密壳、无机器绑定、跳过联网验证）并挂上 MCP 桥（7412）
set K=%~dp0..
cd /d "%K%\origin"
"%K%\origin\jre\bin\java.exe" -javaagent:"%K%\mcp-agent\kenjoy-agent.jar" ^
  -Duser.home=%K%\cleanhome -Djava.io.tmpdir=%K%\tmp ^
  -cp ".;..\clean_jre\plain_core.jar;KenjoyDraw_lib\*" ^
  com.kenjoy.kenjoycnc.KenjoyDraw http://kvenjoy.bceapp.com drawsoft
