package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"time"
)

// ---------- 桥受控工具（外部工具插座接入） ----------
//
// 桥工具经外部工具插座登记，与内置云端工具走同一套审批档位。
// 调用器流程：定位在线桥设备 → 建命令信封 → 下发 → 等待桥端回执 → 回填动作与结果。
// 首批登记只读四项：应用列表、相册图片、使用时长、屏幕截图。
// 红线能力（root/擦除/装未知应用/静默偷拍录屏）不在此登记。

// bridgeOnlineDevice 返回当前在线桥设备（自用单设备场景取唯一在线连接）。
func bridgeOnlineDevice() (string, *bridgeConn, bool) {
	bridgeRegMu.RLock()
	defer bridgeRegMu.RUnlock()
	for id, c := range bridgeReg {
		return id, c, true
	}
	return "", nil, false
}

// bridgeInvoke 通用桥命令调用器：下发命令并等待桥端回执，回填动作与结果文本。
// ctype 为命令类型；title 为动作标题；offlineMsg 为桥离线时的提示。
func bridgeInvoke(ctx context.Context, db *sql.DB, ctype, title, offlineMsg string, raw json.RawMessage) (action, string, error) {
	deviceID, conn, online := bridgeOnlineDevice()
	if !online {
		return action{Tool: ctype, OK: false, Message: offlineMsg}, `{"ok":false,"error":"bridge offline"}`, nil
	}

	cmd, err := createBridgeCommand(ctx, db, deviceID, ctype, raw, 30*time.Second)
	if err != nil {
		return action{Tool: ctype, OK: false, Message: "创建命令失败"}, "", err
	}
	if !dispatchCommand(conn, cmd) {
		return action{Tool: ctype, OK: false, Message: "命令下发失败"}, `{"ok":false,"error":"dispatch failed"}`, nil
	}
	markCommandDelivered(ctx, db, cmd.ID)

	filled, ok := waitCommand(cmd.ID, 25*time.Second)
	if !ok {
		return action{Tool: ctype, OK: false, Message: "桥端响应超时"}, `{"ok":false,"error":"bridge timeout"}`, nil
	}
	if !filled.OK {
		msg := filled.Error
		if msg == "" {
			msg = "桥端执行失败"
		}
		return action{Tool: ctype, OK: false, Message: msg}, string(filled.Result), nil
	}
	return action{Tool: ctype, Title: title, OK: true, Message: "已读取"}, string(filled.Result), nil
}

func invokeAppsList(ctx context.Context, db *sql.DB, raw json.RawMessage) (action, string, error) {
	return bridgeInvoke(ctx, db, "apps.list", "应用列表", "桥设备不在线，无法读取应用列表", raw)
}

func invokeGalleryList(ctx context.Context, db *sql.DB, raw json.RawMessage) (action, string, error) {
	return bridgeInvoke(ctx, db, "gallery.list", "相册图片", "桥设备不在线，无法读取相册", raw)
}

func invokeUsageStats(ctx context.Context, db *sql.DB, raw json.RawMessage) (action, string, error) {
	return bridgeInvoke(ctx, db, "usage.stats", "使用时长", "桥设备不在线，无法读取使用时长", raw)
}

func invokeScreenCapture(ctx context.Context, db *sql.DB, raw json.RawMessage) (action, string, error) {
	return bridgeInvoke(ctx, db, "screen.capture", "屏幕截图", "桥设备不在线，无法截取屏幕", raw)
}

func init() {
	registerExternalTool(ExternalTool{
		Name:     "apps.list",
		PermKey:  "bridge_apps",
		ReadOnly: true,
		Schema: json.RawMessage(`{
			"type": "function",
			"function": {
				"name": "apps.list",
				"description": "读取当前手机上已安装的应用列表（只读）。仅在需要了解装了哪些应用时调用；不做卸载、停用或启动操作。",
				"parameters": {
					"type": "object",
					"properties": {
						"query": {"type": "string", "description": "按名称筛选，可选"},
						"user_only": {"type": "boolean", "description": "是否仅用户安装应用，默认 true"}
					}
				}
			}
		}`),
		Invoke: invokeAppsList,
	})

	registerExternalTool(ExternalTool{
		Name:     "gallery.list",
		PermKey:  "bridge_gallery",
		ReadOnly: true,
		Schema: json.RawMessage(`{
			"type": "function",
			"function": {
				"name": "gallery.list",
				"description": "读取手机相册中的图片清单（只读，不删不改）。仅返回元数据清单，不内嵌大图。",
				"parameters": {
					"type": "object",
					"properties": {
						"limit": {"type": "integer", "description": "返回最近多少张，默认 50"}
					}
				}
			}
		}`),
		Invoke: invokeGalleryList,
	})

	registerExternalTool(ExternalTool{
		Name:     "usage.stats",
		PermKey:  "bridge_usage",
		ReadOnly: true,
		Schema: json.RawMessage(`{
			"type": "function",
			"function": {
				"name": "usage.stats",
				"description": "读取应用前台使用时长（只读），默认当天 0 点至今，返回各应用时长与当天总时长；需要桥端已授予使用情况访问权限。",
				"parameters": {
					"type": "object",
					"properties": {
						"window": {"type": "string", "description": "统计窗口：today=当天（默认），week=近 7 天"},
						"top": {"type": "integer", "description": "按时长降序返回前多少个应用，默认 20"}
					}
				}
			}
		}`),
		Invoke: invokeUsageStats,
	})

	registerExternalTool(ExternalTool{
		Name:     "screen.capture",
		PermKey:  "bridge_screen",
		ReadOnly: true,
		Schema: json.RawMessage(`{
			"type": "function",
			"function": {
				"name": "screen.capture",
				"description": "截取当前屏幕画面并中转（只读，不落库；不做后台静默录屏）。需桥端用户完成屏幕录制授权。",
				"parameters": {"type": "object", "properties": {}}
			}
		}`),
		Invoke: invokeScreenCapture,
	})
}
