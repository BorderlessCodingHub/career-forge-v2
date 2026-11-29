"""OPTIONAL example (NOT executed by the core lab): check version-specific APIs before use."""
from typing import TypedDict
from langgraph.graph import START, END, StateGraph

class State(TypedDict):
    query: str
    evidence: str

def retrieve(state:State):
    return {'evidence':'mock: '+state['query']}

def finish(state:State):
    return {}

graph=StateGraph(State)
graph.add_node('retrieve',retrieve)
graph.add_node('finish',finish)
graph.add_edge(START,'retrieve')
graph.add_edge('retrieve','finish')
graph.add_edge('finish',END)
app=graph.compile()
if __name__=='__main__':
    print(app.invoke({'query':'How does approval work?','evidence':''}))
