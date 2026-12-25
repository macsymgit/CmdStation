use crate::model::CmdId;
use serde::Serialize;
use std::collections::VecDeque;

#[derive(Debug, Clone, Serialize)]
pub struct OutputLine {
    pub id: String,
    pub cmd_id: CmdId,
    pub text: String,
    pub is_stderr: bool,
}

pub struct OutputBuffer {
    lines: VecDeque<OutputLine>,
    limit: usize,
    next_seq: u64,
}

impl OutputBuffer {
    pub fn new(limit: usize) -> Self {
        Self {
            lines: VecDeque::new(),
            limit,
            next_seq: 0,
        }
    }

    pub fn push(&mut self, cmd_id: &str, text: String, is_stderr: bool) -> OutputLine {
        let line = OutputLine {
            id: format!("{}-{}", cmd_id, self.next_seq),
            cmd_id: cmd_id.to_string(),
            text,
            is_stderr,
        };
        self.next_seq += 1;
        self.lines.push_back(line.clone());
        while self.lines.len() > self.limit {
            self.lines.pop_front();
        }
        line
    }

    pub fn lines(&self) -> Vec<OutputLine> {
        self.lines.iter().cloned().collect()
    }

    pub fn clear(&mut self) {
        self.lines.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn push_increments_sequence() {
        let mut b = OutputBuffer::new(10);
        let a = b.push("c1", "line1".into(), false);
        let c = b.push("c1", "line2".into(), false);
        assert_ne!(a.id, c.id);
    }

    #[test]
    fn push_caps_at_limit() {
        let mut b = OutputBuffer::new(3);
        for i in 0..10 {
            b.push("c1", format!("l{}", i), false);
        }
        let lines = b.lines();
        assert_eq!(lines.len(), 3);
        assert_eq!(lines[0].text, "l7");
        assert_eq!(lines[2].text, "l9");
    }

    #[test]
    fn clear_resets_lines_but_not_sequence() {
        let mut b = OutputBuffer::new(10);
        b.push("c1", "a".into(), false);
        b.clear();
        assert!(b.lines().is_empty());
        let next = b.push("c1", "b".into(), false);
        assert!(next.id.ends_with("-1"));
    }
}
