const McpSubmitCard = () => {
	return (
		<div className="vd-card vd-mcp-submit">
			{/* Icon */}
			<i className="codicon codicon-add" style={{ fontSize: "18px" }} />

			{/* Content */}
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					gap: "4px",
					textAlign: "center",
					maxWidth: "480px",
				}}>
				<h3
					style={{
						margin: 0,
						fontSize: "14px",
						fontWeight: 600,
						color: "var(--vscode-foreground)",
					}}>
					Submit MCP Server
				</h3>
				<p style={{ fontSize: "13px", margin: 0, color: "var(--vscode-descriptionForeground)" }}>
					Help others discover great MCP servers by submitting an issue to{" "}
					<a href="https://github.com/modelcontextprotocol/servers">github.com/modelcontextprotocol/servers</a>
				</p>
			</div>
		</div>
	)
}

export default McpSubmitCard
